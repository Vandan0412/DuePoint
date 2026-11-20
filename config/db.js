/**
 * config/db.js
 * Connects Mongoose to MongoDB. The URI defaults to a local MongoDB server.
 */
const mongoose = require('mongoose');

const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/student_calendar';

async function connectDB() {
  try {
    await mongoose.connect(MONGO_URI);
    console.log(`MongoDB connected: ${MONGO_URI}`);
  } catch (err) {
    console.error('Could not connect to MongoDB. Is the MongoDB server running?');
    console.error(err.message);
    process.exit(1);
  }
}

module.exports = { connectDB, MONGO_URI };
