const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema({
  type: {
    type: String,
    enum: ['user', 'bot'],
    required: true
  },
  message: {
    type: String,
    required: true
  },
  timestamp: {
    type: Date,
    default: Date.now
  }
});

const emergencyContactSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true
  },
  phone: {
    type: String,
    required: true
  },
  relationship: {
    type: String,
    default: 'Family'
  }
});

const medicationSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true
  },
  dosage: {
    type: String,
    required: true
  },
  times: [{
    type: String, // Format: "HH:MM" (24-hour)
    required: true
  }],
  instructions: String,
  isActive: {
    type: Boolean,
    default: true
  },
  lastTaken: Date,
  createdAt: {
    type: Date,
    default: Date.now
  }
});

const userSchema = new mongoose.Schema({
  userId: {
    type: String,
    required: true,
    unique: true
  },
  name: {
    type: String,
    default: 'Friend'
  },
  conversations: [messageSchema],
  emergencyContact: emergencyContactSchema,
  medications: [medicationSchema],
  preferences: {
    voiceEnabled: {
      type: Boolean,
      default: true
    },
    fontSize: {
      type: String,
      default: 'large'
    },
    theme: {
      type: String,
      default: 'light'
    },
    medicationReminders: {
      type: Boolean,
      default: true
    }
  },
  lastActive: {
    type: Date,
    default: Date.now
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

// Keep only last 50 messages to manage memory
userSchema.pre('save', function(next) {
  if (this.conversations.length > 50) {
    this.conversations = this.conversations.slice(-50);
  }
  this.lastActive = new Date();
  next();
});

module.exports = mongoose.model('User', userSchema);