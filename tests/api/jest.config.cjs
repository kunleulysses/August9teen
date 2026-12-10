const path = require('node:path');
module.exports = {
  rootDir: __dirname,
  testEnvironment: 'node',
  transform: {},
  setupFiles: ['./setup.cjs'],
  moduleDirectories: ['node_modules', path.resolve(__dirname, '../../FlappyJournal/node_modules')],
  testMatch: ['**/*.test.js']
};
