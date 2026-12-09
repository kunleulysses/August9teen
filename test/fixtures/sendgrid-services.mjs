export const inbox = [];
export const conversations = [];
export const storage = {
  async getUserByEmail(email) {
    return email === 'reader@example.test' ? { id: 7, username: 'fixture-reader' } : undefined;
  },
  async createEmail(record) {
    inbox.push(record);
    return { id: inbox.length };
  }
};
export const conversationService = {
  async processMessage(userId, body, saveJournal) {
    conversations.push({ userId, body, saveJournal });
    return { id: conversations.length };
  }
};
