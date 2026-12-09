import type { Request, Response } from "express";
import { EmailContentExtractor } from "./email-content-extractor";
import { GmailContentParser } from "./gmail-content-parser";
import { storage } from "./storage";

type InboundMessage = ReturnType<typeof EmailContentExtractor.extractFromMultipart>;

function formMessage(fields: Record<string, unknown>): InboundMessage {
  const text = (key: string) => typeof fields[key] === 'string' ? fields[key] as string : '';
  return {
    sender: text('from') || 'unknown@example.com',
    subject: text('subject') || 'No Subject',
    content: text('text') || text('body') || text('plain') || text('body-plain') || text('subject'),
    inReplyTo: text('in-reply-to') || text('inReplyTo') || undefined
  };
}

async function multipartMessage(body: unknown, contentType: string): Promise<InboundMessage | null> {
  if (Buffer.isBuffer(body) || typeof body === 'string') {
    if (body.length === 0) return null;
    if (/;\s*boundary=/i.test(contentType)) {
      // Use the transport's actual boundary, including browser-generated hyphens.
      const payload = typeof body === 'string' ? body : Uint8Array.from(body);
      let form: FormData;
      try {
        form = await new globalThis.Response(payload, { headers: { 'Content-Type': contentType } }).formData();
      } catch {
        return null;
      }
      const fields = Object.fromEntries(form);
      if (['text', 'body', 'plain', 'body-plain'].some(key => typeof fields[key] === 'string' && fields[key])) {
        return formMessage(fields);
      }
    }
    // Retain support for the existing raw-email and HTML-only representations.
    return GmailContentParser.parseContent(body.toString());
  }
  if (body && typeof body === 'object' && !Array.isArray(body) && Object.keys(body).length) {
    return formMessage(body as Record<string, unknown>);
  }
  return null;
}

/** Handle SendGrid Inbound Parse deliveries, including middleware-decoded forms. */
export async function handleSendGridWebhook(req: Request, res: Response) {
  try {
    const contentType = req.headers['content-type'] || '';
    let extractedData: InboundMessage;
    if (contentType.toLowerCase().includes('multipart/form-data')) {
      const parsed = await multipartMessage(req.body, contentType);
      if (!parsed) return res.status(400).json({ error: 'Empty or invalid multipart request body' });
      extractedData = parsed;
    } else if (contentType.toLowerCase().includes('application/json')) {
      const data = req.body || {};
      extractedData = {
        sender: data.from || data.sender?.email || 'unknown@example.com',
        subject: data.subject || 'No Subject',
        content: data.text || data.body || '',
        inReplyTo: data.headers?.['In-Reply-To'] || data['in-reply-to']
      };
    } else {
      extractedData = EmailContentExtractor.extractFromMultipart(req.body ? req.body.toString() : '');
    }

    // Validate extracted content
    if (typeof extractedData.sender !== 'string' || typeof extractedData.content !== 'string' || !extractedData.content.trim()) {
      console.log('❌ No meaningful content extracted from email');
      return res.status(400).json({ 
        error: 'No content could be extracted from the email',
        debug: {
          sender: extractedData.sender,
          subject: extractedData.subject,
          contentType: contentType
        }
      });
    }
    
    // Find user by email
    const emailAddress = extractedData.sender.toLowerCase();
    
    // Try to extract email from "Name <email@domain.com>" format
    const emailMatch = emailAddress.match(/<([^>]+)>/);
    const cleanEmail = emailMatch ? emailMatch[1] : emailAddress;
    
    const user = await storage.getUserByEmail(cleanEmail);
    
    if (!user) {
      console.log('No journal user matched this incoming email');
      return res.status(404).json({ 
        error: 'User not found for email address',
        email: cleanEmail
      });
    }
    
    
    // Save the inbound email
    const savedEmail = await storage.createEmail({
      userId: user.id,
      subject: extractedData.subject,
      content: extractedData.content,
      type: 'inbound' as any
    });
    
    console.log(`✅ Saved inbound email (ID: ${savedEmail.id})`);
    
    // Process the email content and generate contextual response
    try {
      const conversationService = await import('./conversation-service.js');
      
      const conversation = await conversationService.conversationService.processMessage(
        user.id, 
        extractedData.content,
        false // Don't auto-save as journal - let user decide
      );
      
      console.log(`✅ Generated contextual response successfully`);
      
      return res.json({
        success: true,
        message: 'Email processed successfully and contextual response generated',
        emailId: savedEmail.id,
        conversationId: conversation?.id,
        responseGenerated: true,
        user: {
          id: user.id,
          username: user.username
        }
      });
    } catch (conversationError: any) {
      console.error('Response generation failed after inbound email was stored');
      
      // Still return success for email processing even if conversation fails
      return res.json({
        success: true,
        message: 'Email processed successfully, conversation response pending',
        emailId: savedEmail.id,
        responseGenerated: false,
        conversationError: conversationError.message,
        user: {
          id: user.id,
          username: user.username
        }
      });
    }
    
  } catch (error: any) {
    console.error('Could not process the incoming email');
    return res.status(500).json({
      success: false,
      error: 'Internal server error processing email',
      message: error?.message || 'Unknown error'
    });
  }
}