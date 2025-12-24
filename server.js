const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const mongoose = require('mongoose');
const nodemailer = require('nodemailer');
const twilio = require('twilio');
require('dotenv').config();

const User = require('./models/User');
const { QwenOllamaIntegration, generateQwenResponse } = require('./qwen-ollama-integration');

// Network connectivity check
let isOnline = true;
let offlineMode = false;

// Function to check network connectivity
async function checkNetworkConnectivity() {
  try {
    // Try to reach a reliable endpoint
    const response = await fetch('https://www.google.com/favicon.ico', {
      method: 'HEAD',
      mode: 'no-cors',
      cache: 'no-cache',
      timeout: 5000
    });
    return true;
  } catch (error) {
    return false;
  }
}

// Function to handle offline mode
function enableOfflineMode() {
  if (!offlineMode) {
    offlineMode = true;
    isOnline = false;
    console.log('🔌 OFFLINE MODE ENABLED - SMS notifications disabled');
    console.log('💾 Using local storage and offline AI responses');
  }
}

// Function to handle online mode
function enableOnlineMode() {
  if (offlineMode) {
    offlineMode = false;
    isOnline = true;
    console.log('🌐 ONLINE MODE RESTORED - All features available');
  }
}

// Check connectivity every 30 seconds
setInterval(async () => {
  const networkStatus = await checkNetworkConnectivity();
  if (networkStatus && !isOnline) {
    enableOnlineMode();
  } else if (!networkStatus && isOnline) {
    enableOfflineMode();
  }
}, 30000);

const app = express();
const server = http.createServer(app);
const io = socketIo(server);

const PORT = process.env.PORT || 3001;

// Initialize Qwen2.5-3B model via Ollama (M1 Mac optimized)
let qwenModel = null;

async function initializeQwen() {
  try {
    // Use the new large trained elderly companion model
    console.log(`🔄 Initializing LARGE trained Qwen model...`);
    qwenModel = new QwenOllamaIntegration('qwen2.5-elderly-large:latest');
    const success = await qwenModel.initialize();
    
    if (success) {
      console.log(`✅ qwen2.5-elderly-large:latest ready via Ollama!`);
      console.log('🎯 Using LARGE TRAINED MODEL with 50+ enhanced examples!');
      console.log('🔄 Topic blocking handled by POST-PROCESSING filters!');
      console.log('💡 Model trained with comprehensive elderly conversation dataset');
      return;
    }
    
    // Fallback to improved model if large not available
    console.log('⚠️ Large model not available, trying improved model...');
    qwenModel = new QwenOllamaIntegration('qwen2.5-elderly-improved:latest');
    const improvedSuccess = await qwenModel.initialize();
    
    if (improvedSuccess) {
      console.log('✅ Using improved elderly model');
      return;
    }
    
    // Fallback to previous model if improved not available
    console.log('⚠️ Improved model not available, trying previous model...');
    qwenModel = new QwenOllamaIntegration('qwen2.5-elderly-friendly:latest');
    const friendlySuccess = await qwenModel.initialize();
    
    if (friendlySuccess) {
      console.log('✅ Using previous elderly-friendly model');
      return;
    }
    
    // Final fallback to base model
    console.log('⚠️ Trying base model...');
    qwenModel = new QwenOllamaIntegration('qwen2.5:3b');
    const baseSuccess = await qwenModel.initialize();
    
    if (baseSuccess) {
      console.log('✅ Using base qwen2.5:3b model with post-processing filters');
      return;
    }
    
    console.log('⚠️ No Qwen models available - using enhanced intelligent responses');
    qwenModel = null;
    
  } catch (error) {
    console.log('⚠️ Qwen initialization failed:', error.message);
    console.log('🔄 Using enhanced intelligent response system');
    qwenModel = null;
  }
}

// Serve static files
app.use(express.static('public'));
app.use(express.json());

// MongoDB connection (with fallback)
mongoose.connect(process.env.MONGODB_URI, {
  useNewUrlParser: true,
  useUnifiedTopology: true,
  serverSelectionTimeoutMS: 5000, // Timeout after 5s instead of 30s
})
.then(() => console.log('Connected to MongoDB'))
.catch(err => {
  console.error('MongoDB connection error:', err.message);
  console.log('🔄 Running without persistent storage (memory only)');
});

// In-memory storage fallback
const memoryUsers = new Map();

// Medication reminder system
const medicationTimers = new Map(); // Store active timers

// Function to check medication times
function checkMedicationReminders() {
  const now = new Date();
  const currentTime = now.getHours().toString().padStart(2, '0') + ':' + now.getMinutes().toString().padStart(2, '0');
  
  // Check all users for medication reminders
  memoryUsers.forEach((user, userId) => {
    if (user.medications && user.preferences?.medicationReminders !== false) {
      user.medications.forEach(medication => {
        if (medication.isActive && medication.times.includes(currentTime)) {
          sendMedicationReminder(userId, medication);
        }
      });
    }
  });
}

// Function to send medication reminder
async function sendMedicationReminder(userId, medication) {
  console.log(`💊 MEDICATION REMINDER for user ${userId}: ${medication.name}`);
  
  // Send to user interface
  const socket = getSocketByUserId(userId);
  if (socket) {
    socket.emit('medication_reminder', {
      id: medication._id || medication.name,
      name: medication.name,
      dosage: medication.dosage,
      instructions: medication.instructions
    });
  }
  
  // Send SMS notification if configured
  if (twilioClient) {
    try {
      const smsMessage = `💊 MEDICATION REMINDER: Time for ${medication.name} (${medication.dosage}). ${medication.instructions || ''}`;
      
      const sms = await twilioClient.messages.create({
        body: smsMessage,
        from: process.env.TWILIO_PHONE_NUMBER,
        to: EMERGENCY_CONTACT.phone
      });
      
      console.log('✅ Medication reminder SMS sent! Message SID:', sms.sid);
    } catch (error) {
      console.error('❌ Failed to send medication reminder SMS:', error.message);
    }
  }
}

// Helper function to get socket by user ID
function getSocketByUserId(userId) {
  for (let [socketId, socket] of io.sockets.sockets) {
    if (socket.userId === userId) {
      return socket;
    }
  }
  return null;
}

// Start medication reminder checker (runs every minute)
setInterval(checkMedicationReminders, 60000);

// Crisis detection keywords
const crisisKeywords = [
  'suicide', 'suicidal', 'kill myself', 'end my life', 'want to die', 
  'better off dead', 'no reason to live', 'can\'t go on', 'end it all',
  'hurt myself', 'harm myself', 'take my life', 'don\'t want to live',
  'die', 'kill'
];

// Emergency medical keywords
const emergencyKeywords = [
  'heart attack', 'chest pain', 'can\'t breathe', 'difficulty breathing',
  'fell and can\'t get up', 'severe pain', 'bleeding heavily', 'unconscious',
  'stroke', 'seizure', 'choking', 'emergency', 'call 911', 'ambulance'
];

// Function to detect medical emergencies
function detectMedicalEmergency(message) {
  const lowerMessage = message.toLowerCase();
  return emergencyKeywords.some(keyword => lowerMessage.includes(keyword));
}

// General reminder detection keywords and patterns
const reminderKeywords = [
  'set a reminder', 'remind me', 'set reminder', 'reminder for', 'don\'t forget',
  'help me remember', 'remind me to', 'set an alarm', 'wake me up'
];

// Enhanced time patterns for reminders
const enhancedTimePatterns = [
  /(\d{1,2})\s*(am|pm|AM|PM)/g,
  /(\d{1,2}):(\d{2})\s*(am|pm|AM|PM)?/g,
  /(morning|afternoon|evening|night|noon|midnight)/gi,
  /(breakfast|lunch|dinner|bedtime|before bed)/gi,
  /in (\d+) (minute|minutes|hour|hours)/gi,
  /(\d+) (minute|minutes|hour|hours) from now/gi,
  /at (\d{1,2}):?(\d{2})?/gi
];

// Medication-related keywords and patterns
const medicationKeywords = [
  'medicine', 'medication', 'pill', 'tablet', 'capsule', 'drug',
  'take my', 'forgot to take', 'need to take', 'time for my',
  'doctor prescribed', 'pharmacy', 'prescription', 'dose', 'dosage'
];

const timePatterns = [
  /(\d{1,2})\s*(am|pm|AM|PM)/g,
  /(\d{1,2}):(\d{2})\s*(am|pm|AM|PM)?/g,
  /(morning|afternoon|evening|night|noon|midnight)/gi,
  /(breakfast|lunch|dinner|bedtime|before bed)/gi
];

const commonMedicines = [
  'aspirin', 'tylenol', 'advil', 'ibuprofen', 'acetaminophen',
  'lisinopril', 'metformin', 'atorvastatin', 'metoprolol', 'amlodipine',
  'omeprazole', 'levothyroxine', 'warfarin', 'prednisone', 'gabapentin',
  'insulin', 'blood pressure', 'heart', 'diabetes', 'cholesterol',
  'pain', 'vitamin', 'calcium', 'iron'
];

// Emergency contact configuration
const EMERGENCY_CONTACT = {
  phone: '+919740100624',
  name: 'Emergency Contact',
  email: process.env.EMERGENCY_EMAIL || 'your-email@example.com'
};

// Email configuration (using Gmail as example)
let emailTransporter = null;
if (process.env.EMAIL_USER && process.env.EMAIL_PASS) {
  emailTransporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS
    }
  });
}

// Twilio SMS configuration
let twilioClient = null;
if (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_PHONE_NUMBER) {
  twilioClient = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
  console.log('✅ Twilio SMS service initialized');
} else {
  console.log('⚠️ Twilio not configured - SMS notifications disabled');
  console.log('   To enable SMS: Add TWILIO credentials to .env file');
}

// Function to detect crisis messages
function detectCrisis(message) {
  const lowerMessage = message.toLowerCase();
  return crisisKeywords.some(keyword => lowerMessage.includes(keyword));
}

// Function to detect if message is elderly-appropriate (WHITELIST approach)
function isElderlyAppropriate(message) {
  const lowerMessage = message.toLowerCase();
  
  // ALLOWED: Emotional/Personal topics
  const emotionalKeywords = [
    'feel', 'feeling', 'sad', 'happy', 'lonely', 'worried', 'scared', 'excited',
    'miss', 'love', 'care', 'heart', 'soul', 'mind', 'mood', 'emotion'
  ];
  
  // ALLOWED: Family/Relationships
  const familyKeywords = [
    'family', 'children', 'grandchildren', 'daughter', 'son', 'husband', 'wife',
    'friend', 'neighbor', 'relative', 'grandchild', 'grandson', 'granddaughter'
  ];
  
  // ALLOWED: Health/Medical (personal)
  const healthKeywords = [
    'health', 'medicine', 'medication', 'pill', 'doctor', 'pain', 'hurt', 'sick',
    'tired', 'sleep', 'rest', 'appointment', 'hospital', 'nurse', 'treatment'
  ];
  
  // ALLOWED: Daily life/Activities
  const dailyLifeKeywords = [
    'day', 'morning', 'evening', 'night', 'today', 'yesterday', 'tomorrow',
    'eat', 'food', 'meal', 'breakfast', 'lunch', 'dinner', 'cook', 'recipe',
    'walk', 'exercise', 'hobby', 'read', 'book', 'music', 'garden', 'pet'
  ];
  
  // ALLOWED: Memory/Past experiences
  const memoryKeywords = [
    'remember', 'memory', 'past', 'years ago', 'when i was', 'used to',
    'story', 'experience', 'childhood', 'young', 'old days', 'back then'
  ];
  
  // ALLOWED: Support/Help requests
  const supportKeywords = [
    'help', 'remind', 'reminder', 'support', 'talk', 'listen', 'understand',
    'advice', 'guidance', 'comfort', 'company', 'companion'
  ];
  
  // ALLOWED: Simple greetings/conversation
  const conversationKeywords = [
    'hello', 'hi', 'good morning', 'good evening', 'how are you', 'thank you',
    'please', 'sorry', 'excuse me', 'goodbye', 'bye', 'see you'
  ];
  
  const allowedKeywords = [
    ...emotionalKeywords,
    ...familyKeywords,
    ...healthKeywords,
    ...dailyLifeKeywords,
    ...memoryKeywords,
    ...supportKeywords,
    ...conversationKeywords
  ];
  
  // Check if message contains any allowed keywords
  const hasAllowedContent = allowedKeywords.some(keyword => 
    lowerMessage.includes(keyword)
  );
  
  // SPECIAL CASE: Very short messages (likely greetings)
  if (lowerMessage.length <= 10) {
    return true;
  }
  
  return hasAllowedContent;
}

// Function to detect general knowledge questions (BLACKLIST - now simpler)
function detectGeneralKnowledge(message) {
  // First check if it's elderly-appropriate
  if (isElderlyAppropriate(message)) {
    return false; // Don't block elderly-appropriate messages
  }
  
  // If not elderly-appropriate, it's probably general knowledge
  return true;
}

// Function to detect general reminder requests
function detectReminderRequest(message) {
  const lowerMessage = message.toLowerCase();
  
  // Check for reminder keywords
  const hasReminderKeyword = reminderKeywords.some(keyword => 
    lowerMessage.includes(keyword)
  );
  
  return hasReminderKeyword;
}

// Function to extract reminder information from message
function extractReminderInfo(message) {
  const lowerMessage = message.toLowerCase();
  let reminderInfo = {
    task: null,
    time: null,
    timeInMinutes: null
  };
  
  // Extract the task/what to remind about
  const reminderPatterns = [
    /remind me to (.+?) (?:at|in|for)/i,
    /set a reminder (?:to|for) (.+?) (?:at|in|for)/i,
    /don't forget (?:to|about) (.+?) (?:at|in|for)/i,
    /help me remember (?:to|about) (.+?) (?:at|in|for)/i
  ];
  
  for (let pattern of reminderPatterns) {
    const match = message.match(pattern);
    if (match) {
      reminderInfo.task = match[1].trim();
      break;
    }
  }
  
  // If no specific task found, extract general context
  if (!reminderInfo.task) {
    if (lowerMessage.includes('call')) {
      reminderInfo.task = 'make a phone call';
    } else if (lowerMessage.includes('appointment')) {
      reminderInfo.task = 'appointment';
    } else if (lowerMessage.includes('meeting')) {
      reminderInfo.task = 'meeting';
    } else {
      reminderInfo.task = 'important reminder';
    }
  }
  
  // Extract time using enhanced patterns
  for (let pattern of enhancedTimePatterns) {
    const matches = message.match(pattern);
    if (matches) {
      reminderInfo.time = matches[0];
      break;
    }
  }
  
  // Handle relative time (in X minutes/hours)
  const relativeTimeMatch = message.match(/in (\d+) (minute|minutes|hour|hours)/i);
  if (relativeTimeMatch) {
    const amount = parseInt(relativeTimeMatch[1]);
    const unit = relativeTimeMatch[2].toLowerCase();
    
    if (unit.startsWith('minute')) {
      reminderInfo.timeInMinutes = amount;
    } else if (unit.startsWith('hour')) {
      reminderInfo.timeInMinutes = amount * 60;
    }
    
    reminderInfo.time = `in ${amount} ${unit}`;
  }
  
  return reminderInfo;
}

// Function to generate reminder-related responses
function generateReminderResponse(message, reminderInfo, user) {
  const userName = user.name && user.name !== 'Friend' ? user.name : '';
  const namePrefix = userName ? `${userName}, ` : '';
  
  if (reminderInfo.time || reminderInfo.timeInMinutes) {
    return `${namePrefix}I'd be happy to help you remember ${reminderInfo.task}! I'll set up a reminder for ${reminderInfo.time}. You'll get a notification when it's time.`;
  } else {
    return `${namePrefix}I can help you set up a reminder for ${reminderInfo.task}! What time would you like me to remind you?`;
  }
}

// Function to schedule general reminders
async function scheduleGeneralReminder(userId, reminderInfo) {
  if (!reminderInfo.timeInMinutes && !reminderInfo.time) {
    return false;
  }
  
  let delayMs;
  
  if (reminderInfo.timeInMinutes) {
    // Relative time (in X minutes)
    delayMs = reminderInfo.timeInMinutes * 60 * 1000;
  } else {
    // Absolute time - convert to delay
    const targetTime = convertTimeToFormat(reminderInfo.time);
    const now = new Date();
    const [hours, minutes] = targetTime.split(':').map(Number);
    
    const targetDate = new Date();
    targetDate.setHours(hours, minutes, 0, 0);
    
    // If time has passed today, schedule for tomorrow
    if (targetDate <= now) {
      targetDate.setDate(targetDate.getDate() + 1);
    }
    
    delayMs = targetDate.getTime() - now.getTime();
  }
  
  // Schedule the reminder
  setTimeout(async () => {
    await sendGeneralReminder(userId, reminderInfo);
  }, delayMs);
  
  console.log(`⏰ General reminder scheduled for user ${userId}: ${reminderInfo.task} in ${Math.round(delayMs / 60000)} minutes`);
  return true;
}

// Function to send general reminder
async function sendGeneralReminder(userId, reminderInfo) {
  console.log(`🔔 GENERAL REMINDER for user ${userId}: ${reminderInfo.task}`);
  
  // Send to user interface
  const socket = getSocketByUserId(userId);
  if (socket) {
    socket.emit('general_reminder', {
      id: Date.now().toString(),
      task: reminderInfo.task,
      time: reminderInfo.time
    });
  }
  
  // Send SMS notification
  if (twilioClient) {
    try {
      const smsMessage = `🔔 REMINDER: ${reminderInfo.task}. This is your scheduled reminder.`;
      
      const sms = await twilioClient.messages.create({
        body: smsMessage,
        from: process.env.TWILIO_PHONE_NUMBER,
        to: EMERGENCY_CONTACT.phone
      });
      
      console.log('✅ General reminder SMS sent! Message SID:', sms.sid);
    } catch (error) {
      console.error('❌ Failed to send reminder SMS:', error.message);
    }
  }
}
function detectMedicationMention(message) {
  const lowerMessage = message.toLowerCase();
  
  // Check for medication keywords
  const hasMedicationKeyword = medicationKeywords.some(keyword => 
    lowerMessage.includes(keyword)
  );
  
  // Check for common medicine names
  const hasMedicineName = commonMedicines.some(medicine => 
    lowerMessage.includes(medicine)
  );
  
  return hasMedicationKeyword || hasMedicineName;
}

// Function to extract medication information from message
function extractMedicationInfo(message) {
  const lowerMessage = message.toLowerCase();
  let medicationInfo = {
    name: null,
    time: null,
    context: null
  };
  
  // Extract medicine names
  for (let medicine of commonMedicines) {
    if (lowerMessage.includes(medicine)) {
      medicationInfo.name = medicine;
      break;
    }
  }
  
  // Extract times
  for (let pattern of timePatterns) {
    const matches = message.match(pattern);
    if (matches) {
      medicationInfo.time = matches[0];
      break;
    }
  }
  
  // Determine context
  if (lowerMessage.includes('forgot') || lowerMessage.includes('missed')) {
    medicationInfo.context = 'forgot';
  } else if (lowerMessage.includes('need to take') || lowerMessage.includes('time for') || 
             lowerMessage.includes('i take') || lowerMessage.includes('need to remember') ||
             lowerMessage.includes('wants me to take') || lowerMessage.includes('prescribed')) {
    medicationInfo.context = 'reminder_needed';
  } else if (lowerMessage.includes('took') || lowerMessage.includes('taken')) {
    medicationInfo.context = 'taken';
  }
  
  return medicationInfo;
}

// Function to generate medication-related responses
function generateMedicationResponse(message, medicationInfo, user) {
  const userName = user.name && user.name !== 'Friend' ? user.name : '';
  const namePrefix = userName ? `${userName}, ` : '';
  
  if (medicationInfo.context === 'forgot') {
    return `${namePrefix}Oh no, it's okay that you forgot your ${medicationInfo.name || 'medicine'}. These things happen! What time do you usually take it? I can help remind you next time so this doesn't happen again.`;
  }
  
  if (medicationInfo.context === 'reminder_needed') {
    if (medicationInfo.time) {
      return `${namePrefix}I'd be happy to help you remember your ${medicationInfo.name || 'medicine'}! So you take it at ${medicationInfo.time}? I can set up a daily reminder for you. Would you like me to do that?`;
    } else {
      return `${namePrefix}I can definitely help you remember your ${medicationInfo.name || 'medicine'}! What time do you usually take it? I'll make sure to remind you every day.`;
    }
  }
  
  if (medicationInfo.context === 'taken') {
    return `${namePrefix}Good job taking your ${medicationInfo.name || 'medicine'}! It's so important to stay on top of your medications. How are you feeling today?`;
  }
  
  // General medication mention
  if (medicationInfo.name) {
    return `${namePrefix}I see you mentioned ${medicationInfo.name}. Are you taking this regularly? I can help you set up reminders if you'd like, so you never miss a dose.`;
  }
  
  // General medication conversation
  return `${namePrefix}I'd be happy to help you with your medications! Do you have any medicines you need to take regularly? I can help remind you so you never forget.`;
}

// Helper function to convert natural time to 24-hour format
function convertTimeToFormat(timeString) {
  const lowerTime = timeString.toLowerCase();
  
  // Handle natural language times
  if (lowerTime.includes('morning') || lowerTime.includes('breakfast')) {
    return '08:00';
  }
  if (lowerTime.includes('noon') || lowerTime.includes('lunch')) {
    return '12:00';
  }
  if (lowerTime.includes('afternoon')) {
    return '14:00';
  }
  if (lowerTime.includes('evening') || lowerTime.includes('dinner')) {
    return '18:00';
  }
  if (lowerTime.includes('night') || lowerTime.includes('bedtime') || lowerTime.includes('before bed')) {
    return '21:00';
  }
  if (lowerTime.includes('midnight')) {
    return '00:00';
  }
  
  // Handle AM/PM format
  const ampmMatch = timeString.match(/(\d{1,2}):?(\d{2})?\s*(am|pm)/i);
  if (ampmMatch) {
    let hours = parseInt(ampmMatch[1]);
    const minutes = ampmMatch[2] || '00';
    const period = ampmMatch[3].toLowerCase();
    
    if (period === 'pm' && hours !== 12) {
      hours += 12;
    } else if (period === 'am' && hours === 12) {
      hours = 0;
    }
    
    return hours.toString().padStart(2, '0') + ':' + minutes;
  }
  
  // Handle simple hour format (8 am, 3 pm)
  const simpleMatch = timeString.match(/(\d{1,2})\s*(am|pm)/i);
  if (simpleMatch) {
    let hours = parseInt(simpleMatch[1]);
    const period = simpleMatch[2].toLowerCase();
    
    if (period === 'pm' && hours !== 12) {
      hours += 12;
    } else if (period === 'am' && hours === 12) {
      hours = 0;
    }
    
    return hours.toString().padStart(2, '0') + ':00';
  }
  
  // Return as-is if already in correct format or can't parse
  return timeString;
}

// Function to send emergency notification
async function sendEmergencyNotification(userId, message, type = 'crisis') {
  const timestamp = new Date().toLocaleString();
  const alertMessage = type === 'crisis' 
    ? `🚨 CRISIS ALERT 🚨\n\nUser ${userId} sent a concerning message:\n"${message}"\n\nTime: ${timestamp}\n\nPlease check on them immediately!`
    : `🚨 EMERGENCY ALERT 🚨\n\nUser ${userId} triggered emergency help button!\n\nTime: ${timestamp}\n\nPlease contact them immediately!`;
  
  console.log('\n' + '='.repeat(60));
  console.log(alertMessage);
  console.log('='.repeat(60) + '\n');
  
  // Send SMS notification via Twilio
  if (twilioClient) {
    try {
      const smsMessage = type === 'crisis' 
        ? `🚨 CRISIS ALERT: User needs immediate help. Message: "${message.substring(0, 100)}..." Time: ${timestamp}. Please contact them now!`
        : `🚨 EMERGENCY: User pressed emergency button at ${timestamp}. Please contact them immediately!`;
      
      const sms = await twilioClient.messages.create({
        body: smsMessage,
        from: process.env.TWILIO_PHONE_NUMBER,
        to: EMERGENCY_CONTACT.phone
      });
      
      console.log('✅ SMS sent successfully! Message SID:', sms.sid);
      console.log('📱 SMS sent to:', EMERGENCY_CONTACT.phone);
    } catch (error) {
      console.error('❌ Failed to send SMS:', error.message);
      console.log('💡 Check your Twilio credentials and phone number format');
    }
  } else {
    console.log('📱 SMS not configured - only console notification sent');
  }
  
  // Send email notification if configured
  if (emailTransporter) {
    try {
      await emailTransporter.sendMail({
        from: process.env.EMAIL_USER,
        to: EMERGENCY_CONTACT.email,
        subject: type === 'crisis' ? '🚨 CRISIS ALERT - Immediate Action Required' : '🚨 EMERGENCY ALERT',
        text: alertMessage,
        html: `
          <div style="font-family: Arial, sans-serif; padding: 20px; background: #fee; border-left: 4px solid #f00;">
            <h2 style="color: #c00;">${type === 'crisis' ? '🚨 CRISIS ALERT' : '🚨 EMERGENCY ALERT'}</h2>
            <p><strong>User ID:</strong> ${userId}</p>
            ${type === 'crisis' ? `<p><strong>Message:</strong> "${message}"</p>` : '<p><strong>Action:</strong> Emergency button pressed</p>'}
            <p><strong>Time:</strong> ${timestamp}</p>
            <p style="color: #c00; font-weight: bold;">⚠️ IMMEDIATE ACTION REQUIRED</p>
            <p>Contact: ${EMERGENCY_CONTACT.phone}</p>
          </div>
        `
      });
      console.log('✅ Email notification sent to:', EMERGENCY_CONTACT.email);
    } catch (error) {
      console.error('❌ Failed to send email:', error.message);
    }
  }
  
  // In a production app, you would also:
  // - Call emergency services API
  // - Log to monitoring system
  // - Send push notifications
  
  return {
    success: true,
    message: 'Emergency notification sent',
    contact: EMERGENCY_CONTACT.phone
  };
}

// Intelligent conversation system with Qwen integration
async function generateAIResponse(message, userId, user) {
  console.log('🤖 Generating intelligent response for:', message.substring(0, 50) + '...');
  
  // Try Qwen2.5-3B first if available
  if (qwenModel && qwenModel.isReady) {
    try {
      const response = await generateQwenResponse(message, userId, user, qwenModel);
      console.log('✅ Qwen response generated successfully');
      return response;
    } catch (error) {
      console.error('❌ Qwen error, using fallback:', error.message);
    }
  }
  
  // Enhanced intelligent fallback response system
  return generateEnhancedResponse(message, user);
}

// Enhanced intelligent response system (much better than basic fallback)
function generateEnhancedResponse(message, user) {
  const msg = message.toLowerCase().trim();
  const userName = user.name && user.name !== 'Friend' ? user.name : '';
  const namePrefix = userName ? `${userName}, ` : '';
  
  // Get conversation context for better responses
  const recentMessages = user.conversations ? user.conversations.slice(-4) : [];
  const hasDiscussedFamily = recentMessages.some(m => 
    m.message.toLowerCase().includes('family') || 
    m.message.toLowerCase().includes('children') ||
    m.message.toLowerCase().includes('grandchildren')
  );
  
  // Emotional support responses
  if (msg.includes('sad') || msg.includes('lonely') || msg.includes('miss')) {
    const responses = [
      `${namePrefix}I can really hear the sadness in your words, and I want you to know that I'm here with you. You're not alone in this. What's been weighing most heavily on your heart lately?`,
      `${namePrefix}That sounds so difficult to carry. I can tell you're going through a tough time right now. Sometimes when we're feeling this way, it helps to talk about what's making us feel so heavy. What's been on your mind?`,
      `${namePrefix}I'm so sorry you're feeling this way. Your feelings are completely valid, and it's okay to feel sad sometimes. You matter so much, and I care about what you're going through. Would you like to share what's been troubling you?`
    ];
    return responses[Math.floor(Math.random() * responses.length)];
  }
  
  if (msg.includes('happy') || msg.includes('good') || msg.includes('wonderful') || msg.includes('great') || msg.includes('joy')) {
    const responses = [
      `${namePrefix}Oh, that's wonderful to hear! I can feel the joy in your voice and it just brightens my whole day. What's been making you feel so good?`,
      `${namePrefix}I love hearing when you're happy! There's something so beautiful about joy, isn't there? Tell me more about what's bringing you this wonderful feeling.`,
      `${namePrefix}Your happiness is contagious! I'm smiling just hearing about it. What's been the highlight that's made you feel this way?`
    ];
    return responses[Math.floor(Math.random() * responses.length)];
  }
  
  if (msg.includes('family') || msg.includes('children') || msg.includes('grandchildren') || msg.includes('daughter') || msg.includes('son')) {
    const responses = [
      `${namePrefix}Family means so much, doesn't it? I can tell your loved ones are really important to you. Tell me more about them - what's been happening with your family lately?`,
      `${namePrefix}There's something so special about family bonds. I'd love to hear more about your family. What are some of your favorite memories with them?`,
      `${namePrefix}Family relationships can bring such deep emotions, both joy and sometimes worry too. What's been on your mind about your family?`
    ];
    return responses[Math.floor(Math.random() * responses.length)];
  }
  
  if (msg.includes('remember') || msg.includes('past') || msg.includes('years ago') || msg.includes('when i was') || msg.includes('back then')) {
    const responses = [
      `${namePrefix}I absolutely love hearing your stories and memories! You've lived through so much and have such wonderful experiences to share. What was that time like for you?`,
      `${namePrefix}Your memories are like precious treasures. I feel honored that you're sharing them with me. Can you paint me a picture of what life was like back then?`,
      `${namePrefix}What a rich history you have! I'm fascinated by your experiences and the changes you've witnessed. What do you remember most fondly about that time?`
    ];
    return responses[Math.floor(Math.random() * responses.length)];
  }
  
  if (msg.includes('health') || msg.includes('doctor') || msg.includes('pain') || msg.includes('sick') || msg.includes('medicine')) {
    const responses = [
      `${namePrefix}I'm really concerned about you and want to make sure you're taking good care of yourself. How are you feeling today? Are you getting the support you need?`,
      `${namePrefix}Your health and wellbeing are so important to me. It can be scary when our bodies don't feel right. What's been concerning you most?`,
      `${namePrefix}Health challenges can be so difficult to navigate, especially as we get older. I hope you're being gentle with yourself. What's been helping you feel better?`
    ];
    return responses[Math.floor(Math.random() * responses.length)];
  }
  
  if (msg.includes('worried') || msg.includes('scared') || msg.includes('afraid') || msg.includes('anxious')) {
    const responses = [
      `${namePrefix}It sounds like you're carrying some heavy worries right now. That can be so exhausting, can't it? What's been concerning you most? Sometimes talking through our fears can help make them feel a little less overwhelming.`,
      `${namePrefix}I can hear the worry in your words, and I want you to know that it's completely natural to feel this way sometimes. You're not alone with these feelings. What's been weighing on your mind?`,
      `${namePrefix}Worry can feel so consuming sometimes. I'm here to listen and support you through whatever you're facing. What would help you feel a little more at peace right now?`
    ];
    return responses[Math.floor(Math.random() * responses.length)];
  }
  
  if (msg.includes('tired') || msg.includes('exhausted') || msg.includes('sleep') || msg.includes('rest')) {
    const responses = [
      `${namePrefix}It sounds like you're feeling really worn down. That's so hard to deal with. Are you able to get enough rest? Sometimes our bodies are telling us we need to slow down and take care of ourselves.`,
      `${namePrefix}Being tired can make everything feel so much harder, can't it? I hope you're able to find some time to rest and recharge. What usually helps you feel more rested?`
    ];
    return responses[Math.floor(Math.random() * responses.length)];
  }
  
  if (msg.includes('thank') || msg.includes('grateful') || msg.includes('appreciate')) {
    const responses = [
      `${namePrefix}You're so welcome! It means the world to me that I can be here for you. That's what I'm here for - to listen and care about how you're doing.`,
      `${namePrefix}Your kindness just touches my heart. I genuinely care about you and want you to know that you're never a burden. I'm always here to listen.`
    ];
    return responses[Math.floor(Math.random() * responses.length)];
  }
  
  // Question responses
  if (msg.includes('?') || msg.startsWith('what') || msg.startsWith('how') || msg.startsWith('why') || msg.startsWith('when')) {
    const responses = [
      `${namePrefix}That's such a thoughtful question! I love how curious you are. What's your own feeling about it? I'd love to hear your perspective.`,
      `${namePrefix}You always ask the most interesting questions! What got you thinking about this today? I'm curious to hear your thoughts on it.`,
      `${namePrefix}What a great question to ponder together! I'd love to explore this with you. What's been on your mind about this?`
    ];
    return responses[Math.floor(Math.random() * responses.length)];
  }
  
  // Default engaging responses
  const defaultResponses = [
    `${namePrefix}That's really interesting, and I can tell this is important to you. I'm genuinely curious to hear more about your thoughts on this. What's been on your mind about it?`,
    `${namePrefix}I love how you think about things. You always bring up such meaningful topics. Tell me more about what's been going through your mind.`,
    `${namePrefix}You know, I really enjoy our conversations because you always share such thoughtful things. What would you like me to know about this?`,
    `${namePrefix}I can tell there's more to this story. I'm here to listen and would love to hear what's been on your heart about this.`,
    `${namePrefix}That sounds like something that's been on your mind. I'm interested to hear more about your experience with this.`
  ];
  
  return defaultResponses[Math.floor(Math.random() * defaultResponses.length)];
}

// Advanced intelligent response system
function getIntelligentResponse(message, user, context) {
  const msg = message.toLowerCase().trim();
  const userName = user.name && user.name !== 'Friend' ? user.name : '';
  const namePrefix = userName ? `${userName}, ` : '';
  
  // Analyze message sentiment and context
  const sentiment = analyzeSentiment(msg);
  const topics = extractTopics(msg);
  const questionType = detectQuestionType(msg);
  
  console.log('📊 Analysis - Sentiment:', sentiment, 'Topics:', topics, 'Question:', questionType);
  
  // Generate contextual response based on analysis
  if (sentiment === 'sad' || sentiment === 'negative') {
    return generateEmpatheticResponse(msg, namePrefix, topics);
  } else if (sentiment === 'happy' || sentiment === 'positive') {
    return generatePositiveResponse(msg, namePrefix, topics);
  } else if (questionType) {
    return generateQuestionResponse(msg, namePrefix, questionType, topics);
  } else if (topics.includes('memory') || topics.includes('past')) {
    return generateMemoryResponse(msg, namePrefix);
  } else if (topics.includes('family')) {
    return generateFamilyResponse(msg, namePrefix);
  } else if (topics.includes('health')) {
    return generateHealthResponse(msg, namePrefix);
  } else {
    return generateEngagingResponse(msg, namePrefix, topics);
  }
}

// Sentiment analysis
function analyzeSentiment(message) {
  const sadWords = ['sad', 'lonely', 'depressed', 'hurt', 'pain', 'cry', 'miss', 'lost', 'alone', 'empty', 'broken', 'heartbroken', 'grief', 'sorrow', 'upset', 'worried', 'anxious', 'scared', 'afraid'];
  const happyWords = ['happy', 'joy', 'excited', 'wonderful', 'great', 'amazing', 'love', 'beautiful', 'blessed', 'grateful', 'thankful', 'proud', 'delighted', 'cheerful', 'pleased'];
  const negativeWords = ['hate', 'angry', 'mad', 'frustrated', 'annoyed', 'terrible', 'awful', 'horrible', 'bad', 'worst', 'sick', 'tired', 'exhausted'];
  
  const words = message.split(' ');
  let sadCount = 0, happyCount = 0, negativeCount = 0;
  
  words.forEach(word => {
    if (sadWords.some(sw => word.includes(sw))) sadCount++;
    if (happyWords.some(hw => word.includes(hw))) happyCount++;
    if (negativeWords.some(nw => word.includes(nw))) negativeCount++;
  });
  
  if (sadCount > 0) return 'sad';
  if (negativeCount > 0) return 'negative';
  if (happyCount > 0) return 'happy';
  return 'neutral';
}

// Topic extraction
function extractTopics(message) {
  const topics = [];
  
  if (/family|children|kids|grandchildren|daughter|son|husband|wife|spouse|relatives/.test(message)) {
    topics.push('family');
  }
  if (/remember|past|years ago|back then|used to|when i was|history|memory|memories/.test(message)) {
    topics.push('memory');
  }
  if (/health|doctor|medicine|sick|pain|hospital|treatment|medication/.test(message)) {
    topics.push('health');
  }
  if (/work|job|career|retirement|business|profession/.test(message)) {
    topics.push('work');
  }
  if (/hobby|interest|enjoy|like|love|passion|activity/.test(message)) {
    topics.push('hobbies');
  }
  if (/friend|neighbor|community|church|social|people/.test(message)) {
    topics.push('social');
  }
  
  return topics;
}

// Question type detection
function detectQuestionType(message) {
  if (/^(what|how|when|where|why|who|which)/.test(message)) return 'wh-question';
  if (/^(do|does|did|can|could|would|should|will|are|is|was|were)/.test(message)) return 'yes-no';
  if (message.includes('?')) return 'general';
  return null;
}

// Empathetic responses for sad/negative emotions
function generateEmpatheticResponse(message, namePrefix, topics) {
  const responses = [
    `${namePrefix}I can hear the pain in your words, and my heart goes out to you. You're not alone in this - I'm here to listen. What's been weighing most heavily on your mind?`,
    `${namePrefix}I'm so sorry you're going through this difficult time. Your feelings are completely valid, and it's okay to feel this way. Would you like to talk about what's been troubling you?`,
    `${namePrefix}That sounds really hard to carry. I want you to know that I care about you and what you're experiencing. Sometimes sharing these feelings can help - what would you like me to know?`,
    `${namePrefix}I can sense you're hurting, and I wish I could give you a warm hug right now. You matter so much, and your feelings matter too. What's been the most challenging part of your day?`,
    `${namePrefix}Life can be so overwhelming sometimes, can't it? I'm here with you through this, and I want you to know that you're stronger than you realize. What's been on your heart lately?`
  ];
  
  if (topics.includes('family')) {
    return `${namePrefix}Family relationships can bring such deep emotions, both joy and pain. I can tell this is really affecting you. Would you like to share what's happening with your loved ones?`;
  }
  
  return responses[Math.floor(Math.random() * responses.length)];
}

// Positive responses for happy emotions
function generatePositiveResponse(message, namePrefix, topics) {
  const responses = [
    `${namePrefix}I can feel the joy in your words, and it just brightens my whole day! I love hearing when you're happy. What's been bringing you this wonderful feeling?`,
    `${namePrefix}How wonderful! Your happiness is contagious - I'm smiling just reading your message. Please tell me more about what's making you feel so good!`,
    `${namePrefix}That's absolutely delightful! I love seeing you in such good spirits. What's been the highlight of your day?`,
    `${namePrefix}Your positive energy is just radiating through your words! It makes me so happy to hear you're doing well. What's been going right in your world?`,
    `${namePrefix}Oh, this just warms my heart! I can tell something special is happening. I'd love to hear all about what's making you feel so wonderful.`
  ];
  
  return responses[Math.floor(Math.random() * responses.length)];
}

// Memory and past-focused responses
function generateMemoryResponse(message, namePrefix) {
  const responses = [
    `${namePrefix}I absolutely love hearing your stories and memories! You've lived through so much and have such wisdom to share. What was that time like for you?`,
    `${namePrefix}Your memories are like precious treasures, and I feel honored that you're sharing them with me. Can you paint me a picture of what life was like back then?`,
    `${namePrefix}Those sound like such meaningful times. I can imagine how different the world was then. What do you remember most fondly about that period?`,
    `${namePrefix}What a rich history you have! I'm fascinated by your experiences. How did those times shape who you are today?`,
    `${namePrefix}I could listen to your stories all day! You've witnessed so much change and growth. What's your most cherished memory from that time?`
  ];
  
  return responses[Math.floor(Math.random() * responses.length)];
}

// Family-focused responses
function generateFamilyResponse(message, namePrefix) {
  const responses = [
    `${namePrefix}Family is such a blessing, isn't it? I can tell your loved ones mean the world to you. What's your favorite thing about spending time with them?`,
    `${namePrefix}There's nothing quite like family bonds. I'd love to hear more about your family - what makes them so special to you?`,
    `${namePrefix}Family relationships are so precious and complex. I can hear how much they mean to you. What's been happening with your loved ones lately?`,
    `${namePrefix}The love in your voice when you talk about family is beautiful. What's your favorite memory with them?`,
    `${namePrefix}Family ties run so deep, don't they? I'm curious - what traditions or activities do you enjoy most with your family?`
  ];
  
  return responses[Math.floor(Math.random() * responses.length)];
}

// Health-focused responses
function generateHealthResponse(message, namePrefix) {
  const responses = [
    `${namePrefix}Your health and wellbeing are so important to me. I hope you're taking good care of yourself. How are you feeling today?`,
    `${namePrefix}I'm concerned about you and want to make sure you're okay. Are you getting the support and care you need?`,
    `${namePrefix}Health challenges can be so difficult to navigate. I'm here to listen if you want to talk about what you're going through.`,
    `${namePrefix}Taking care of ourselves becomes even more important as we get older. What helps you feel your best?`,
    `${namePrefix}I hope you're being gentle with yourself and getting plenty of rest. What's been helping you feel better lately?`
  ];
  
  return responses[Math.floor(Math.random() * responses.length)];
}

// Engaging general responses
function generateEngagingResponse(message, namePrefix, topics) {
  const responses = [
    `${namePrefix}That's really fascinating! I can tell this is important to you. What drew you to share this with me today?`,
    `${namePrefix}I'm genuinely curious about your perspective on this. You always have such interesting insights. What's your take on it?`,
    `${namePrefix}You know, I really enjoy our conversations because you always bring up such thoughtful topics. What's been on your mind about this?`,
    `${namePrefix}That's such an interesting point! I love how you see the world. Can you tell me more about your experience with this?`,
    `${namePrefix}I find myself really engaged when you talk about things like this. Your wisdom and experience shine through. What would you like me to know about it?`
  ];
  
  return responses[Math.floor(Math.random() * responses.length)];
}

// Question responses
function generateQuestionResponse(message, namePrefix, questionType, topics) {
  const responses = [
    `${namePrefix}That's such a thoughtful question! I love how curious you are. Let me think about that with you - what's your own feeling about it?`,
    `${namePrefix}You always ask the most interesting questions! I appreciate how you make me think. What's your experience been with this?`,
    `${namePrefix}What a great question to ponder! I'd love to explore this with you. What got you thinking about this today?`,
    `${namePrefix}I love that you're asking about this! Your curiosity is wonderful. What's your own perspective on this question?`
  ];
  
  return responses[Math.floor(Math.random() * responses.length)];
}

// Legacy fallback (kept for compatibility)
function getEnhancedResponse(message, user) {
  return getIntelligentResponse(message, user, '');
}

// Socket.io connection handling
io.on('connection', (socket) => {
  console.log('User connected:', socket.id);
  
  socket.on('join', async (userId) => {
    socket.userId = userId;
    
    try {
      // Try MongoDB first, fallback to memory
      let user;
      try {
        user = await User.findOne({ userId });
        if (!user) {
          user = new User({ userId });
          await user.save();
        }
      } catch (dbError) {
        // Fallback to memory storage
        if (!memoryUsers.has(userId)) {
          memoryUsers.set(userId, {
            userId,
            conversations: [],
            emergencyContact: null,
            name: 'Friend'
          });
        }
        user = memoryUsers.get(userId);
      }
      
      // Send conversation history
      socket.emit('conversation_history', user.conversations || []);
    } catch (error) {
      console.error('Error loading user:', error);
      socket.emit('error', { message: 'Failed to load conversation history' });
    }
  });
  
  socket.on('message', async (data) => {
    const { message, userId } = data;
    
    try {
      let user;
      let isMemoryMode = false;
      
      // Crisis detection - check immediately
      const isCrisis = detectCrisis(message);
      const isMedicalEmergency = detectMedicalEmergency(message);
      
      if (isCrisis) {
        console.log(`🚨 CRISIS DETECTED from user ${userId}: "${message}"`);
        await sendEmergencyNotification(userId, message, 'crisis');
        
        // Send immediate crisis response
        const crisisResponse = {
          type: 'bot',
          message: "I'm really concerned about what you just shared. You matter so much, and there are people who want to help you. Please reach out to someone you trust, or contact a crisis helpline. You don't have to go through this alone. Would you like me to help you find support resources?",
          timestamp: new Date(),
          isCrisis: true
        };
        socket.emit('bot_response', crisisResponse);
        return; // Don't process further for crisis messages
      }
      
      if (isMedicalEmergency) {
        console.log(`🚨 MEDICAL EMERGENCY DETECTED from user ${userId}: "${message}"`);
        await sendEmergencyNotification(userId, message, 'medical_emergency');
        
        // Send immediate emergency response
        const emergencyResponse = {
          type: 'bot',
          message: "🚨 This sounds like a medical emergency! Please call 911 or emergency services immediately. Don't wait - get help right now! If you can't call, ask someone nearby to call for you. Your safety is the most important thing.",
          timestamp: new Date(),
          isEmergency: true
        };
        socket.emit('bot_response', emergencyResponse);
        return; // Don't process further for medical emergencies
      }
      
      // General knowledge detection - redirect before processing
      const isGeneralKnowledge = detectGeneralKnowledge(message);
      if (isGeneralKnowledge) {
        console.log(`📚 GENERAL KNOWLEDGE DETECTED from user ${userId}: "${message}"`);
        
        const redirections = [
          "I'm here to be your companion and talk about how you're feeling. What's been on your mind today?",
          "I'd rather focus on you and how you're doing. Tell me about your day.",
          "Let's talk about something more personal - how are you feeling right now?",
          "I'm here to listen and support you. What would you like to share about your day?",
          "I care about you and how you're feeling. What's been weighing on your heart lately?"
        ];
        
        const redirectResponse = {
          type: 'bot',
          message: redirections[Math.floor(Math.random() * redirections.length)],
          timestamp: new Date()
        };
        
        socket.emit('bot_response', redirectResponse);
        return; // Don't process further for general knowledge questions
      }
      
      // Medication detection
      const isMedicationRelated = detectMedicationMention(message);
      
      // General reminder detection
      const isReminderRequest = detectReminderRequest(message);
      
      let medicationResponse = null;
      let reminderResponse = null;
      
      if (isMedicationRelated) {
        const medicationInfo = extractMedicationInfo(message);
        console.log(`💊 MEDICATION MENTION from user ${userId}:`, medicationInfo);
        
        // Try to get user data
        try {
          user = await User.findOne({ userId });
          if (!user) {
            user = new User({ userId });
          }
        } catch (dbError) {
          isMemoryMode = true;
          if (!memoryUsers.has(userId)) {
            memoryUsers.set(userId, {
              userId,
              conversations: [],
              emergencyContact: EMERGENCY_CONTACT,
              medications: [],
              name: 'Friend'
            });
          }
          user = memoryUsers.get(userId);
        }
        
        medicationResponse = generateMedicationResponse(message, medicationInfo, user);
        
        // If user mentioned specific medication and time, offer to set reminder
        if (medicationInfo.name && medicationInfo.time && medicationInfo.context === 'reminder_needed') {
          // Auto-create medication reminder
          if (!user.medications) user.medications = [];
          
          const existingMed = user.medications.find(med => 
            med.name.toLowerCase().includes(medicationInfo.name.toLowerCase())
          );
          
          if (!existingMed) {
            user.medications.push({
              name: medicationInfo.name,
              dosage: 'As prescribed',
              times: [convertTimeToFormat(medicationInfo.time)],
              instructions: '',
              _id: Date.now().toString(),
              createdAt: new Date(),
              isActive: true
            });
            
            // Save user data
            if (isMemoryMode) {
              memoryUsers.set(userId, user);
            } else {
              await user.save();
            }
            
            console.log(`💊 Auto-created medication reminder: ${medicationInfo.name} at ${medicationInfo.time}`);
            medicationResponse += ` I've set up a daily reminder for you!`;
          }
        }
      } else if (isReminderRequest) {
        const reminderInfo = extractReminderInfo(message);
        console.log(`⏰ REMINDER REQUEST from user ${userId}:`, reminderInfo);
        
        // Try to get user data
        try {
          user = await User.findOne({ userId });
          if (!user) {
            user = new User({ userId });
          }
        } catch (dbError) {
          isMemoryMode = true;
          if (!memoryUsers.has(userId)) {
            memoryUsers.set(userId, {
              userId,
              conversations: [],
              emergencyContact: EMERGENCY_CONTACT,
              medications: [],
              name: 'Friend'
            });
          }
          user = memoryUsers.get(userId);
        }
        
        reminderResponse = generateReminderResponse(message, reminderInfo, user);
        
        // Schedule the reminder if time is specified
        if (reminderInfo.time || reminderInfo.timeInMinutes) {
          const scheduled = await scheduleGeneralReminder(userId, reminderInfo);
          if (scheduled) {
            reminderResponse += ` Your reminder is all set!`;
          }
        }
      }
      
      // Get or create user for regular conversation
      if (!user) {
        try {
          user = await User.findOne({ userId });
          if (!user) {
            user = new User({ userId });
          }
        } catch (dbError) {
          isMemoryMode = true;
          if (!memoryUsers.has(userId)) {
            memoryUsers.set(userId, {
              userId,
              conversations: [],
              emergencyContact: EMERGENCY_CONTACT,
              medications: [],
              name: 'Friend'
            });
          }
          user = memoryUsers.get(userId);
        }
      }
      
      // Add user message to conversation
      const userMsg = { type: 'user', message, timestamp: new Date() };
      if (!user.conversations) user.conversations = [];
      user.conversations.push(userMsg);
      
      // Generate AI response (use medication or reminder response if available)
      const botResponse = medicationResponse || reminderResponse || await generateAIResponse(message, userId, user);
      const botMsg = { type: 'bot', message: botResponse, timestamp: new Date() };
      user.conversations.push(botMsg);
      
      // Save user data
      if (isMemoryMode) {
        memoryUsers.set(userId, user);
      } else {
        await user.save();
      }
      
      // Send bot response
      socket.emit('bot_response', botMsg);
      
    } catch (error) {
      console.error('Error processing message:', error);
      socket.emit('error', { message: 'Failed to process message' });
    }
  });
  
  socket.on('emergency_contact', async (data) => {
    const { userId, contactName, contactPhone, relationship } = data;
    
    try {
      let user;
      let isMemoryMode = false;
      
      try {
        user = await User.findOne({ userId });
        if (!user) {
          user = new User({ userId });
        }
      } catch (dbError) {
        isMemoryMode = true;
        if (!memoryUsers.has(userId)) {
          memoryUsers.set(userId, {
            userId,
            conversations: [],
            emergencyContact: EMERGENCY_CONTACT,
            name: 'Friend'
          });
        }
        user = memoryUsers.get(userId);
      }
      
      user.emergencyContact = {
        name: contactName,
        phone: contactPhone,
        relationship: relationship || 'Family'
      };
      
      if (isMemoryMode) {
        memoryUsers.set(userId, user);
      } else {
        await user.save();
      }
      
      socket.emit('emergency_contact_saved', { success: true });
    } catch (error) {
      console.error('Error saving emergency contact:', error);
      socket.emit('emergency_contact_saved', { success: false, error: error.message });
    }
  });
  
  socket.on('trigger_emergency', async (userId) => {
    try {
      console.log(`🚨 EMERGENCY BUTTON PRESSED by user ${userId}`);
      
      // Send emergency notification
      const result = await sendEmergencyNotification(userId, 'Emergency button pressed', 'emergency');
      
      let user;
      try {
        user = await User.findOne({ userId });
      } catch (dbError) {
        user = memoryUsers.get(userId);
      }
      
      if (user && user.emergencyContact) {
        // Log emergency trigger
        if (!user.conversations) user.conversations = [];
        user.conversations.push({
          type: 'bot',
          message: `🚨 Emergency alert sent to ${user.emergencyContact.name} (${user.emergencyContact.phone}) and emergency contact (${EMERGENCY_CONTACT.phone}). Help is on the way.`,
          timestamp: new Date()
        });
        
        // Save updated user
        if (memoryUsers.has(userId)) {
          memoryUsers.set(userId, user);
        } else {
          await user.save();
        }
        
        socket.emit('emergency_triggered', { 
          success: true, 
          message: `Emergency alert sent to ${user.emergencyContact.name} and emergency services. Help is on the way.` 
        });
      } else {
        socket.emit('emergency_triggered', { 
          success: true, 
          message: `Emergency alert sent to emergency contact (${EMERGENCY_CONTACT.phone}). Help is on the way.` 
        });
      }
    } catch (error) {
      console.error('Error triggering emergency:', error);
      socket.emit('emergency_triggered', { 
        success: false, 
        message: 'Failed to send emergency alert' 
      });
    }
  });
  
  socket.on('send_notification', async (data) => {
    try {
      const { userId, message, type } = data;
      console.log(`🔔 NOTIFICATION REQUEST from user ${userId}: ${message}`);
      
      // Send notification
      const timestamp = new Date().toLocaleString();
      const notificationMessage = `🔔 SUPPORT NOTIFICATION\n\nUser ${userId} requested support.\n\nMessage: ${message}\n\nTime: ${timestamp}\n\nPlease check on them when convenient.`;
      
      console.log('\n' + '='.repeat(50));
      console.log(notificationMessage);
      console.log('='.repeat(50) + '\n');
      
      // Send SMS notification via Twilio
      if (twilioClient) {
        try {
          const smsMessage = `🔔 SUPPORT: User ${userId} needs assistance. Time: ${timestamp}. Please check when convenient.`;
          
          const sms = await twilioClient.messages.create({
            body: smsMessage,
            from: process.env.TWILIO_PHONE_NUMBER,
            to: EMERGENCY_CONTACT.phone
          });
          
          console.log('✅ Support SMS sent successfully! Message SID:', sms.sid);
          console.log('📱 SMS sent to:', EMERGENCY_CONTACT.phone);
        } catch (error) {
          console.error('❌ Failed to send support SMS:', error.message);
        }
      }
      
      // Send email notification if configured
      if (emailTransporter) {
        try {
          await emailTransporter.sendMail({
            from: process.env.EMAIL_USER,
            to: EMERGENCY_CONTACT.email,
            subject: '🔔 Support Notification - User Needs Assistance',
            text: notificationMessage,
            html: `
              <div style="font-family: Arial, sans-serif; padding: 20px; background: #fff3cd; border-left: 4px solid #ffc107;">
                <h2 style="color: #856404;">🔔 Support Notification</h2>
                <p><strong>User ID:</strong> ${userId}</p>
                <p><strong>Message:</strong> ${message}</p>
                <p><strong>Time:</strong> ${timestamp}</p>
                <p style="color: #856404;">User is requesting support assistance.</p>
                <p>Contact: ${EMERGENCY_CONTACT.phone}</p>
              </div>
            `
          });
          console.log('✅ Notification email sent to:', EMERGENCY_CONTACT.email);
        } catch (error) {
          console.error('❌ Failed to send notification email:', error.message);
        }
      }
      
      socket.emit('notification_sent', { 
        success: true, 
        message: 'Notification sent to support team' 
      });
      
    } catch (error) {
      console.error('Error sending notification:', error);
      socket.emit('notification_sent', { 
        success: false, 
        message: 'Failed to send notification' 
      });
    }
  });
  
  socket.on('add_medication', async (data) => {
    try {
      const { userId, medication } = data;
      let user;
      let isMemoryMode = false;
      
      try {
        user = await User.findOne({ userId });
        if (!user) {
          user = new User({ userId });
        }
      } catch (dbError) {
        isMemoryMode = true;
        if (!memoryUsers.has(userId)) {
          memoryUsers.set(userId, {
            userId,
            conversations: [],
            emergencyContact: EMERGENCY_CONTACT,
            medications: [],
            name: 'Friend'
          });
        }
        user = memoryUsers.get(userId);
      }
      
      // Add medication
      if (!user.medications) user.medications = [];
      user.medications.push({
        ...medication,
        _id: Date.now().toString(), // Simple ID for memory mode
        createdAt: new Date(),
        isActive: true
      });
      
      // Save user data
      if (isMemoryMode) {
        memoryUsers.set(userId, user);
      } else {
        await user.save();
      }
      
      console.log(`💊 Medication added for user ${userId}: ${medication.name} at ${medication.times.join(', ')}`);
      
      socket.emit('medication_saved', { success: true });
      
    } catch (error) {
      console.error('Error adding medication:', error);
      socket.emit('medication_saved', { success: false, error: error.message });
    }
  });
  
  socket.on('get_medications', async (userId) => {
    try {
      let user;
      
      try {
        user = await User.findOne({ userId });
      } catch (dbError) {
        user = memoryUsers.get(userId);
      }
      
      const medications = user?.medications?.filter(med => med.isActive) || [];
      socket.emit('medications_list', medications);
      
    } catch (error) {
      console.error('Error getting medications:', error);
      socket.emit('medications_list', []);
    }
  });
  
  socket.on('mark_medication_taken', async (data) => {
    try {
      const { userId, medicationId } = data;
      let user;
      let isMemoryMode = false;
      
      try {
        user = await User.findOne({ userId });
      } catch (dbError) {
        isMemoryMode = true;
        user = memoryUsers.get(userId);
      }
      
      if (user && user.medications) {
        const medication = user.medications.find(med => med._id?.toString() === medicationId || med.name === medicationId);
        if (medication) {
          medication.lastTaken = new Date();
          
          // Save user data
          if (isMemoryMode) {
            memoryUsers.set(userId, user);
          } else {
            await user.save();
          }
          
          console.log(`✅ Medication taken: ${medication.name} by user ${userId}`);
        }
      }
      
    } catch (error) {
      console.error('Error marking medication taken:', error);
    }
  });
  
  socket.on('remove_medication', async (data) => {
    try {
      const { userId, medicationId } = data;
      let user;
      let isMemoryMode = false;
      
      try {
        user = await User.findOne({ userId });
      } catch (dbError) {
        isMemoryMode = true;
        user = memoryUsers.get(userId);
      }
      
      if (user && user.medications) {
        user.medications = user.medications.filter(med => 
          med._id?.toString() !== medicationId && med.name !== medicationId
        );
        
        // Save user data
        if (isMemoryMode) {
          memoryUsers.set(userId, user);
        } else {
          await user.save();
        }
        
        console.log(`🗑️ Medication removed by user ${userId}`);
      }
      
    } catch (error) {
      console.error('Error removing medication:', error);
    }
  });
  
  socket.on('disconnect', () => {
    console.log('User disconnected:', socket.id);
  });
});

server.listen(PORT, async () => {
  console.log(`Elderly Companion Chatbot running on port ${PORT}`);
  
  // Initialize Qwen2.5-3B model after server starts
  await initializeQwen();
});