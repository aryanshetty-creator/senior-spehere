// Modern Companion Chat App
class CompanionChat {
    constructor() {
        console.log('🏗️ CompanionChat constructor called');
        
        try {
            this.socket = io();
            console.log('✅ Socket.IO initialized');
            
            this.userId = this.generateUserId();
            console.log('✅ User ID generated:', this.userId);
            
            this.isListening = false;
            this.recognition = null;
            this.synthesis = window.speechSynthesis;
            this.voiceEnabled = false;
            this.voiceReminderShown = false;
            console.log('✅ Voice properties initialized');
            
            console.log('🔧 Initializing elements...');
            this.initializeElements();
            
            console.log('🔌 Initializing socket...');
            this.initializeSocket();
            
            console.log('🎤 Initializing voice...');
            this.initializeVoice();
            
            console.log('🔗 Binding events...');
            this.bindEvents();
            
            console.log('⚙️ Loading settings...');
            this.loadSettings();
            
            console.log('🌐 Connecting to server...');
            // Connect to server
            this.socket.emit('join', this.userId);
            
            console.log('✅ CompanionChat fully initialized');
            
        } catch (error) {
            console.error('❌ Error in CompanionChat constructor:', error);
            throw error;
        }
    }
    
    initializeElements() {
        console.log('🔧 Finding DOM elements...');
        
        // Chat elements
        this.chatMessages = document.getElementById('chatMessages');
        this.messageInput = document.getElementById('messageInput');
        this.sendBtn = document.getElementById('sendBtn');
        this.voiceBtn = document.getElementById('voiceBtn');
        this.stopSpeechBtn = document.getElementById('stopSpeechBtn');
        
        console.log('📝 Chat elements found:');
        console.log('  chatMessages:', !!this.chatMessages);
        console.log('  messageInput:', !!this.messageInput);
        console.log('  sendBtn:', !!this.sendBtn);
        console.log('  voiceBtn:', !!this.voiceBtn);
        console.log('  stopSpeechBtn:', !!this.stopSpeechBtn);
        
        // Settings elements
        this.settingsBtn = document.getElementById('settingsBtn');
        this.settingsPanel = document.getElementById('settingsPanel');
        this.closeSettings = document.getElementById('closeSettings');
        this.overlay = document.getElementById('overlay');
        
        // Settings inputs
        this.userName = document.getElementById('userName');
        this.voiceEnabledCheckbox = document.getElementById('voiceEnabled');
        this.fontSizeRadios = document.querySelectorAll('input[name="fontSize"]');
        this.emergencyName = document.getElementById('emergencyName');
        this.emergencyPhone = document.getElementById('emergencyPhone');
        this.saveEmergencyBtn = document.getElementById('saveEmergencyBtn');
        this.emergencyBtn = document.getElementById('emergencyBtn');
        this.notifyBtn = document.getElementById('notifyBtn');
        
        console.log('⚙️ Settings elements found:');
        console.log('  settingsBtn:', !!this.settingsBtn);
        console.log('  settingsPanel:', !!this.settingsPanel);
        console.log('  userName:', !!this.userName);
        console.log('  voiceEnabledCheckbox:', !!this.voiceEnabledCheckbox);
        
        // Check critical elements
        if (!this.messageInput) {
            console.error('❌ CRITICAL: messageInput not found!');
        }
        if (!this.sendBtn) {
            console.error('❌ CRITICAL: sendBtn not found!');
        }
        
        console.log('✅ Element initialization complete');
    }
    
    initializeSocket() {
        this.socket.on('conversation_history', (history) => {
            this.displayConversationHistory(history);
        });
        
        this.socket.on('bot_response', (message) => {
            this.hideTypingIndicator();
            
            // Check if it's a crisis response
            if (message.isCrisis) {
                this.displayCrisisMessage(message.message);
                this.showCrisisResources();
            } else {
                this.displayMessage(message.message, 'bot');
            }
            
            // Auto-speak bot responses if voice is enabled
            const voiceEnabledCheckbox = document.getElementById('voiceEnabled');
            if (voiceEnabledCheckbox && voiceEnabledCheckbox.checked) {
                // Small delay to let the message appear first
                setTimeout(() => {
                    this.speak(message.message);
                }, 500);
            } else {
                // Show a subtle reminder about voice features
                this.showVoiceReminder();
            }
        });
        
        this.socket.on('emergency_contact_saved', (response) => {
            if (response.success) {
                this.showNotification('Emergency contact saved successfully!', 'success');
            } else {
                this.showNotification('Failed to save emergency contact', 'error');
            }
        });
        
        this.socket.on('emergency_triggered', (response) => {
            if (response.success) {
                this.showNotification(response.message, 'success');
            } else {
                this.showNotification(response.message, 'error');
            }
        });
        
        this.socket.on('medication_reminder', (data) => {
            this.showMedicationReminder(data);
        });
        
        this.socket.on('general_reminder', (data) => {
            this.showGeneralReminder(data);
        });
        
        this.socket.on('error', (error) => {
            this.showNotification(error.message, 'error');
        });
    }
    
    initializeVoice() {
        // Initialize Speech Recognition
        if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
            const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
            this.recognition = new SpeechRecognition();
            
            // Configure for elderly users
            this.recognition.continuous = false;
            this.recognition.interimResults = true; // Show interim results for better feedback
            this.recognition.lang = 'en-US';
            this.recognition.maxAlternatives = 1;
            
            // Add timeout handling for elderly users who might speak slowly
            this.recognitionTimeout = null;
            
            this.recognition.onstart = () => {
                console.log('🎤 Voice recognition started');
                this.isListening = true;
                this.voiceBtn.classList.add('recording');
                this.voiceBtn.innerHTML = '<i class="fas fa-stop"></i>';
                this.showVoiceStatus('Listening... Speak now');
                
                // Set a longer timeout for elderly users
                this.recognitionTimeout = setTimeout(() => {
                    if (this.isListening) {
                        this.recognition.stop();
                        this.showVoiceStatus('Voice timeout - please try again');
                    }
                }, 10000); // 10 seconds timeout
            };
            
            this.recognition.onend = () => {
                console.log('🎤 Voice recognition ended');
                this.isListening = false;
                this.voiceBtn.classList.remove('recording');
                this.voiceBtn.innerHTML = '<i class="fas fa-microphone"></i>';
                this.hideVoiceStatus();
                
                if (this.recognitionTimeout) {
                    clearTimeout(this.recognitionTimeout);
                    this.recognitionTimeout = null;
                }
            };
            
            this.recognition.onresult = (event) => {
                console.log('🎤 Voice recognition result:', event);
                
                // Handle interim results for better user feedback
                let interimTranscript = '';
                let finalTranscript = '';
                
                for (let i = event.resultIndex; i < event.results.length; i++) {
                    const transcript = event.results[i][0].transcript;
                    if (event.results[i].isFinal) {
                        finalTranscript += transcript;
                    } else {
                        interimTranscript += transcript;
                    }
                }
                
                // Show interim results in input field
                if (interimTranscript) {
                    this.messageInput.value = interimTranscript;
                    this.showVoiceStatus('Listening... "' + interimTranscript + '"');
                }
                
                // Process final result
                if (finalTranscript) {
                    console.log('🎤 Final transcript:', finalTranscript);
                    this.messageInput.value = finalTranscript.trim();
                    this.hideVoiceStatus();
                    
                    // Auto-send after a brief delay to allow user to see the text
                    setTimeout(() => {
                        if (this.messageInput.value.trim()) {
                            this.sendMessage();
                        }
                    }, 1000);
                }
            };
            
            this.recognition.onerror = (event) => {
                console.error('🎤 Speech recognition error:', event.error);
                this.isListening = false;
                this.voiceBtn.classList.remove('recording');
                this.voiceBtn.innerHTML = '<i class="fas fa-microphone"></i>';
                
                let errorMessage = 'Voice recognition failed. ';
                switch (event.error) {
                    case 'no-speech':
                        errorMessage += 'No speech detected. Please try again.';
                        break;
                    case 'audio-capture':
                        errorMessage += 'Microphone not available.';
                        break;
                    case 'not-allowed':
                        errorMessage += 'Microphone permission denied.';
                        break;
                    case 'network':
                        errorMessage += 'Network error. Please check your connection.';
                        break;
                    default:
                        errorMessage += 'Please try again.';
                }
                
                this.showNotification(errorMessage, 'error');
                this.hideVoiceStatus();
                
                if (this.recognitionTimeout) {
                    clearTimeout(this.recognitionTimeout);
                    this.recognitionTimeout = null;
                }
            };
        } else {
            console.log('🎤 Speech recognition not supported');
            this.voiceBtn.style.display = 'none';
        }
        
        // Initialize Speech Synthesis
        this.synthesis = window.speechSynthesis;
        this.currentUtterance = null;
        
        // Load voices when available
        this.loadVoices();
        
        // Handle voice loading (some browsers load voices asynchronously)
        if (this.synthesis.onvoiceschanged !== undefined) {
            this.synthesis.onvoiceschanged = () => {
                this.loadVoices();
            };
        }
    }
    
    bindEvents() {
        console.log('🔗 Binding events...');
        console.log('📝 Message input element:', this.messageInput);
        console.log('🔘 Send button element:', this.sendBtn);
        
        if (!this.messageInput) {
            console.error('❌ Cannot bind events: messageInput is null');
            return;
        }
        
        if (!this.sendBtn) {
            console.error('❌ Cannot bind events: sendBtn is null');
            return;
        }
        
        // Send message events
        this.sendBtn.addEventListener('click', () => {
            console.log('🖱️ Send button clicked');
            this.sendMessage();
        });
        
        this.messageInput.addEventListener('keypress', (e) => {
            console.log('⌨️ Key pressed:', e.key);
            if (e.key === 'Enter') {
                console.log('↩️ Enter key pressed, sending message');
                this.sendMessage();
            }
        });
        
        console.log('✅ Core events bound successfully');
        
        // Voice input
        if (this.voiceBtn) {
            this.voiceBtn.addEventListener('click', () => this.toggleVoiceInput());
        }
        if (this.stopSpeechBtn) {
            this.stopSpeechBtn.addEventListener('click', () => this.stopSpeaking());
        }
        
        // Settings panel
        if (this.settingsBtn) {
            this.settingsBtn.addEventListener('click', () => this.openSettings());
        }
        if (this.closeSettings) {
            this.closeSettings.addEventListener('click', () => this.closeSettingsPanel());
        }
        if (this.overlay) {
            this.overlay.addEventListener('click', () => this.closeSettingsPanel());
        }
        
        // Settings inputs
        if (this.userName) {
            this.userName.addEventListener('change', () => this.saveSettings());
        }
        if (this.voiceEnabledCheckbox) {
            this.voiceEnabledCheckbox.addEventListener('change', () => this.saveSettings());
        }
        if (this.fontSizeRadios) {
            this.fontSizeRadios.forEach(radio => {
                radio.addEventListener('change', () => this.updateFontSize());
            });
        }
        
        // Emergency contact
        if (this.saveEmergencyBtn) {
            this.saveEmergencyBtn.addEventListener('click', () => this.saveEmergencyContact());
        }
        if (this.emergencyBtn) {
            this.emergencyBtn.addEventListener('click', () => this.triggerEmergency());
        }
        if (this.notifyBtn) {
            this.notifyBtn.addEventListener('click', () => this.sendNotification());
        }
        
        console.log('✅ All events bound successfully');
    }
    
    generateUserId() {
        return 'user_' + Math.random().toString(36).substring(2, 11);
    }
    
    sendMessage() {
        console.log('🚀 sendMessage called');
        const message = this.messageInput.value.trim();
        console.log('📝 Message:', message);
        
        if (!message) {
            console.log('⚠️ Empty message, returning');
            return;
        }
        
        console.log('📤 Sending message to server');
        
        // Display user message
        this.displayMessage(message, 'user');
        this.messageInput.value = '';
        
        // Show typing indicator
        this.showTypingIndicator();
        
        // Send to server
        this.socket.emit('message', {
            message: message,
            userId: this.userId
        });
        
        console.log('✅ Message sent');
    }
    
    displayMessage(message, type) {
        const messageDiv = document.createElement('div');
        messageDiv.className = `message ${type}`;
        
        const avatar = document.createElement('div');
        avatar.className = 'message-avatar';
        avatar.innerHTML = type === 'user' ? '<i class="fas fa-user"></i>' : '<i class="fas fa-heart"></i>';
        
        const content = document.createElement('div');
        content.className = 'message-content';
        
        const text = document.createElement('p');
        text.className = 'message-text';
        text.textContent = message;
        
        const time = document.createElement('div');
        time.className = 'message-time';
        time.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        
        content.appendChild(text);
        content.appendChild(time);
        messageDiv.appendChild(avatar);
        messageDiv.appendChild(content);
        
        // Remove welcome message if it exists
        const welcomeMessage = this.chatMessages.querySelector('.welcome-message');
        if (welcomeMessage) {
            welcomeMessage.remove();
        }
        
        this.chatMessages.appendChild(messageDiv);
        this.scrollToBottom();
    }
    
    displayCrisisMessage(message) {
        const messageDiv = document.createElement('div');
        messageDiv.className = 'message bot crisis';
        
        const avatar = document.createElement('div');
        avatar.className = 'message-avatar crisis';
        avatar.innerHTML = '<i class="fas fa-exclamation-triangle"></i>';
        
        const content = document.createElement('div');
        content.className = 'message-content crisis';
        
        const text = document.createElement('p');
        text.className = 'message-text';
        text.textContent = message;
        
        const time = document.createElement('div');
        time.className = 'message-time';
        time.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        
        content.appendChild(text);
        content.appendChild(time);
        messageDiv.appendChild(avatar);
        messageDiv.appendChild(content);
        
        // Remove welcome message if it exists
        const welcomeMessage = this.chatMessages.querySelector('.welcome-message');
        if (welcomeMessage) {
            welcomeMessage.remove();
        }
        
        this.chatMessages.appendChild(messageDiv);
        this.scrollToBottom();
        
        // Show crisis notification
        this.showNotification('🚨 Crisis support resources have been activated. Help is available.', 'crisis');
    }
    
    showCrisisResources() {
        const resourcesDiv = document.createElement('div');
        resourcesDiv.className = 'crisis-resources';
        resourcesDiv.innerHTML = `
            <div class="crisis-header">
                <i class="fas fa-heart"></i>
                <h3>You're Not Alone - Help is Available</h3>
            </div>
            <div class="crisis-content">
                <p><strong>Crisis Helplines:</strong></p>
                <ul>
                    <li><strong>National Suicide Prevention:</strong> 988</li>
                    <li><strong>Crisis Text Line:</strong> Text HOME to 741741</li>
                    <li><strong>Emergency Services:</strong> 911</li>
                </ul>
                <button class="btn-emergency" onclick="window.open('tel:988')">
                    <i class="fas fa-phone"></i> Call Crisis Helpline
                </button>
            </div>
        `;
        
        this.chatMessages.appendChild(resourcesDiv);
        this.scrollToBottom();
    }
    
    displayConversationHistory(history) {
        if (history && history.length > 0) {
            // Remove welcome message
            const welcomeMessage = this.chatMessages.querySelector('.welcome-message');
            if (welcomeMessage) {
                welcomeMessage.remove();
            }
            
            history.forEach(msg => {
                this.displayMessage(msg.message, msg.type);
            });
        }
    }
    
    showTypingIndicator() {
        const indicator = document.createElement('div');
        indicator.className = 'typing-indicator';
        indicator.innerHTML = `
            <div class="message-avatar">
                <i class="fas fa-heart"></i>
            </div>
            <div class="typing-dots">
                <span></span>
                <span></span>
                <span></span>
            </div>
        `;
        this.chatMessages.appendChild(indicator);
        this.scrollToBottom();
    }
    
    hideTypingIndicator() {
        const indicator = this.chatMessages.querySelector('.typing-indicator');
        if (indicator) {
            indicator.remove();
        }
    }
    
    scrollToBottom() {
        this.chatMessages.scrollTop = this.chatMessages.scrollHeight;
    }
    
    toggleVoiceInput() {
        if (!this.recognition) {
            this.showNotification('Voice input not supported in this browser. Please use Chrome, Safari, or Edge.', 'error');
            return;
        }
        
        if (this.isListening) {
            console.log('🎤 Stopping voice recognition');
            this.recognition.stop();
            this.isListening = false;
        } else {
            console.log('🎤 Starting voice recognition');
            
            // Request microphone permission first
            navigator.mediaDevices.getUserMedia({ audio: true })
                .then(() => {
                    console.log('🎤 Microphone permission granted');
                    this.recognition.start();
                })
                .catch((error) => {
                    console.error('🎤 Microphone permission denied:', error);
                    this.showNotification('Microphone access is required for voice input. Please allow microphone access and try again.', 'error');
                });
        }
    }
    
    speak(text) {
        if (!this.synthesis) {
            console.log('🔊 Speech synthesis not available');
            return;
        }
        
        // Check if voice is enabled in settings
        const voiceEnabledCheckbox = document.getElementById('voiceEnabled');
        if (!voiceEnabledCheckbox || !voiceEnabledCheckbox.checked) {
            return;
        }
        
        // Cancel any ongoing speech
        this.synthesis.cancel();
        
        // Clean text for better speech
        const cleanText = this.cleanTextForSpeech(text);
        
        if (!cleanText.trim()) {
            return;
        }
        
        console.log('🔊 Speaking:', cleanText);
        
        const utterance = new SpeechSynthesisUtterance(cleanText);
        
        // Configure for elderly users - slower, clearer speech
        utterance.rate = 0.8; // Slower rate for better comprehension
        utterance.pitch = 1.0; // Normal pitch
        utterance.volume = 0.9; // Slightly louder
        
        // Use the best available voice
        if (this.preferredVoice) {
            utterance.voice = this.preferredVoice;
        }
        
        // Add speech events
        utterance.onstart = () => {
            console.log('🔊 Speech started');
            this.currentUtterance = utterance;
            this.showSpeechStatus('Speaking...');
            this.stopSpeechBtn.style.display = 'block';
        };
        
        utterance.onend = () => {
            console.log('🔊 Speech ended');
            this.currentUtterance = null;
            this.hideSpeechStatus();
            this.stopSpeechBtn.style.display = 'none';
        };
        
        utterance.onerror = (event) => {
            console.error('🔊 Speech error:', event.error);
            this.currentUtterance = null;
            this.hideSpeechStatus();
            this.stopSpeechBtn.style.display = 'none';
        };
        
        // Speak the text
        this.synthesis.speak(utterance);
    }
    
    cleanTextForSpeech(text) {
        // Remove or replace text that doesn't speak well
        return text
            .replace(/[🤖💊🔔❤️💝🤝🛡️📝👤🚨⚠️✅❌]/g, '') // Remove emojis
            .replace(/\*\*(.*?)\*\*/g, '$1') // Remove markdown bold
            .replace(/\*(.*?)\*/g, '$1') // Remove markdown italic
            .replace(/`(.*?)`/g, '$1') // Remove code backticks
            .replace(/\n+/g, '. ') // Replace newlines with periods
            .replace(/\s+/g, ' ') // Normalize whitespace
            .replace(/([.!?])\s*([.!?])/g, '$1 ') // Fix multiple punctuation
            .trim();
    }
    
    loadVoices() {
        const voices = this.synthesis.getVoices();
        console.log('🔊 Available voices:', voices.length);
        
        // Find the best voice for elderly users (clear, pleasant, not too fast)
        const preferredVoiceNames = [
            'Samantha', // macOS
            'Karen', // Windows
            'Moira', // macOS
            'Susan', // Windows
            'Google US English Female', // Chrome
            'Microsoft Zira Desktop', // Windows
            'Microsoft David Desktop', // Windows
        ];
        
        // Try to find a preferred voice
        this.preferredVoice = null;
        for (const voiceName of preferredVoiceNames) {
            const voice = voices.find(v => v.name.includes(voiceName));
            if (voice) {
                this.preferredVoice = voice;
                console.log('🔊 Selected voice:', voice.name);
                break;
            }
        }
        
        // Fallback to any English female voice
        if (!this.preferredVoice) {
            this.preferredVoice = voices.find(voice => 
                voice.lang.startsWith('en') && 
                (voice.name.toLowerCase().includes('female') || 
                 voice.name.toLowerCase().includes('woman'))
            );
        }
        
        // Final fallback to any English voice
        if (!this.preferredVoice) {
            this.preferredVoice = voices.find(voice => voice.lang.startsWith('en'));
        }
        
        if (this.preferredVoice) {
            console.log('🔊 Using voice:', this.preferredVoice.name);
        } else {
            console.log('🔊 No suitable voice found, using default');
        }
    }
    
    stopSpeaking() {
        if (this.synthesis && this.currentUtterance) {
            console.log('🔊 Stopping speech');
            this.synthesis.cancel();
            this.currentUtterance = null;
            this.hideSpeechStatus();
            this.stopSpeechBtn.style.display = 'none';
            this.showNotification('Speech stopped', 'info');
        }
    }
    
    showVoiceStatus(message) {
        let status = document.getElementById('voiceStatus');
        if (!status) {
            status = document.createElement('div');
            status.id = 'voiceStatus';
            status.style.cssText = `
                position: fixed;
                top: 80px;
                left: 50%;
                transform: translateX(-50%);
                background: var(--primary-color);
                color: white;
                padding: 12px 24px;
                border-radius: var(--radius);
                box-shadow: var(--shadow-lg);
                z-index: 1000;
                font-size: 16px;
                animation: fadeIn 0.3s ease-out;
            `;
            document.body.appendChild(status);
        }
        status.textContent = message;
        status.style.display = 'block';
    }
    
    hideVoiceStatus() {
        const status = document.getElementById('voiceStatus');
        if (status) {
            status.style.display = 'none';
        }
    }
    
    showSpeechStatus(message) {
        let status = document.getElementById('speechStatus');
        if (!status) {
            status = document.createElement('div');
            status.id = 'speechStatus';
            status.style.cssText = `
                position: fixed;
                bottom: 100px;
                right: 20px;
                background: var(--success-color);
                color: white;
                padding: 8px 16px;
                border-radius: var(--radius);
                box-shadow: var(--shadow-lg);
                z-index: 1000;
                font-size: 14px;
                animation: fadeIn 0.3s ease-out;
            `;
            document.body.appendChild(status);
        }
        status.textContent = message;
        status.style.display = 'block';
    }
    
    hideSpeechStatus() {
        const status = document.getElementById('speechStatus');
        if (status) {
            status.style.display = 'none';
        }
    }
    
    showVoiceReminder() {
        // Only show reminder once per session
        if (this.voiceReminderShown) return;
        
        // Check if this is the first bot response
        const botMessages = this.chatMessages.querySelectorAll('.message.bot');
        if (botMessages.length === 1) { // First bot response
            setTimeout(() => {
                const reminder = document.createElement('div');
                reminder.className = 'voice-reminder';
                reminder.innerHTML = `
                    <div class="voice-reminder-content">
                        <i class="fas fa-volume-up"></i>
                        <span>💡 Tip: Enable voice responses in settings to hear my replies!</span>
                        <button class="btn-small" onclick="this.parentElement.parentElement.remove(); app.openSettings();">
                            Enable Voice
                        </button>
                        <button class="btn-small-secondary" onclick="this.parentElement.parentElement.remove(); app.voiceReminderShown = true;">
                            Dismiss
                        </button>
                    </div>
                `;
                
                reminder.style.cssText = `
                    position: fixed;
                    top: 20px;
                    left: 50%;
                    transform: translateX(-50%);
                    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                    color: white;
                    padding: 16px 24px;
                    border-radius: 12px;
                    box-shadow: 0 8px 32px rgba(0,0,0,0.3);
                    z-index: 1000;
                    animation: slideDown 0.5s ease-out;
                    max-width: 400px;
                    text-align: center;
                `;
                
                document.body.appendChild(reminder);
                
                // Auto-remove after 8 seconds
                setTimeout(() => {
                    if (reminder.parentNode) {
                        reminder.style.animation = 'slideUp 0.3s ease-in';
                        setTimeout(() => {
                            if (reminder.parentNode) {
                                reminder.parentNode.removeChild(reminder);
                            }
                        }, 300);
                    }
                }, 8000);
                
                this.voiceReminderShown = true;
            }, 2000); // Show after 2 seconds
        }
    }
    
    openSettings() {
        this.settingsPanel.classList.add('open');
        this.overlay.classList.add('active');
        document.body.style.overflow = 'hidden';
    }
    
    closeSettingsPanel() {
        this.settingsPanel.classList.remove('open');
        this.overlay.classList.remove('active');
        document.body.style.overflow = '';
    }
    
    saveSettings() {
        const settings = {
            userName: this.userName.value,
            voiceEnabled: this.voiceEnabledCheckbox.checked
        };
        
        localStorage.setItem('companionChatSettings', JSON.stringify(settings));
        this.showNotification('Settings saved!', 'success');
    }
    
    loadSettings() {
        const settings = localStorage.getItem('companionChatSettings');
        if (settings) {
            const parsed = JSON.parse(settings);
            this.userName.value = parsed.userName || '';
            this.voiceEnabledCheckbox.checked = parsed.voiceEnabled || false;
        }
        
        // Load font size
        const fontSize = localStorage.getItem('fontSize') || 'normal';
        const radio = document.querySelector(`input[name="fontSize"][value="${fontSize}"]`);
        if (radio) {
            radio.checked = true;
            this.updateFontSize();
        }
    }
    
    updateFontSize() {
        const selectedSize = document.querySelector('input[name="fontSize"]:checked').value;
        document.body.className = `font-${selectedSize}`;
        localStorage.setItem('fontSize', selectedSize);
    }
    
    saveEmergencyContact() {
        const name = this.emergencyName.value.trim();
        const phone = this.emergencyPhone.value.trim();
        
        if (!name || !phone) {
            this.showNotification('Please enter both name and phone number', 'error');
            return;
        }
        
        this.socket.emit('emergency_contact', {
            userId: this.userId,
            contactName: name,
            contactPhone: phone,
            relationship: 'Emergency Contact'
        });
    }
    
    triggerEmergency() {
        if (confirm('Are you sure you want to trigger an emergency alert?')) {
            this.socket.emit('trigger_emergency', this.userId);
        }
    }
    
    sendNotification() {
        if (confirm('Send a notification to the support team?')) {
            this.socket.emit('send_notification', {
                userId: this.userId,
                message: 'User requested support notification',
                type: 'notification'
            });
            this.showNotification('Notification sent to support team!', 'success');
        }
    }
    
    showMedicationReminder(data) {
        const reminder = document.createElement('div');
        reminder.className = 'medication-reminder';
        reminder.innerHTML = `
            <h3>💊 Time for your medicine!</h3>
            <p><strong>${data.name}</strong> - ${data.dosage || 'As prescribed'}</p>
            ${data.instructions ? `<p><em>${data.instructions}</em></p>` : ''}
            <div class="medication-reminder-actions">
                <button class="btn-primary" onclick="this.parentElement.parentElement.remove(); app.markTaken('${data.id}')">
                    ✅ Taken
                </button>
                <button class="btn-secondary" onclick="this.parentElement.parentElement.remove(); app.snoozeReminder('${data.id}')">
                    ⏰ Remind in 10 min
                </button>
            </div>
        `;
        
        document.body.appendChild(reminder);
        
        // Auto-remove after 2 minutes if no action
        setTimeout(() => {
            if (reminder.parentNode) {
                reminder.parentNode.removeChild(reminder);
            }
        }, 120000);
    }
    
    markTaken(medicationId) {
        this.socket.emit('mark_medication_taken', {
            userId: this.userId,
            medicationId
        });
        this.showNotification('Medication marked as taken!', 'success');
    }
    
    snoozeReminder(medicationId) {
        this.socket.emit('snooze_medication', {
            userId: this.userId,
            medicationId,
            snoozeMinutes: 10
        });
        this.showNotification('Reminder snoozed for 10 minutes', 'success');
    }
    
    showGeneralReminder(data) {
        const reminder = document.createElement('div');
        reminder.className = 'general-reminder';
        reminder.innerHTML = `
            <h3>🔔 Reminder!</h3>
            <p><strong>${data.task}</strong></p>
            <p><em>Scheduled for: ${data.time || 'now'}</em></p>
            <div class="reminder-actions">
                <button class="btn-primary" onclick="this.parentElement.parentElement.remove(); app.markReminderDone('${data.id}')">
                    ✅ Done
                </button>
                <button class="btn-secondary" onclick="this.parentElement.parentElement.remove(); app.snoozeGeneralReminder('${data.id}')">
                    ⏰ Snooze 10 min
                </button>
            </div>
        `;
        
        document.body.appendChild(reminder);
        
        // Auto-remove after 2 minutes if no action
        setTimeout(() => {
            if (reminder.parentNode) {
                reminder.parentNode.removeChild(reminder);
            }
        }, 120000);
    }
    
    markReminderDone(reminderId) {
        this.socket.emit('mark_reminder_done', {
            userId: this.userId,
            reminderId
        });
        this.showNotification('Reminder marked as done!', 'success');
    }
    
    snoozeGeneralReminder(reminderId) {
        this.socket.emit('snooze_general_reminder', {
            userId: this.userId,
            reminderId,
            snoozeMinutes: 10
        });
        this.showNotification('Reminder snoozed for 10 minutes', 'success');
    }
    
    testVoice() {
        const testMessage = "Hello! I'm your companion chatbot. This is how I sound when voice responses are enabled. I speak slowly and clearly so you can understand me easily.";
        
        // Enable voice temporarily for the test
        const wasEnabled = this.voiceEnabledCheckbox.checked;
        this.voiceEnabledCheckbox.checked = true;
        
        // Speak the test message
        this.speak(testMessage);
        
        // Show notification
        this.showNotification('Playing voice test. You should hear me speaking now!', 'info');
        
        // If voice wasn't enabled before, ask if they want to keep it enabled
        if (!wasEnabled) {
            setTimeout(() => {
                if (confirm('Did you hear the voice test? Would you like to keep voice responses enabled?')) {
                    this.saveSettings();
                    this.showNotification('Voice responses enabled! I will now speak all my replies.', 'success');
                } else {
                    this.voiceEnabledCheckbox.checked = false;
                }
            }, 8000); // Wait for speech to finish
        }
    }
    
    showNotification(message, type = 'info') {
        // Create notification element
        const notification = document.createElement('div');
        notification.className = `notification ${type}`;
        
        let bgColor = 'var(--primary-color)';
        if (type === 'success') bgColor = 'var(--success-color)';
        if (type === 'error') bgColor = 'var(--danger-color)';
        if (type === 'crisis') bgColor = '#dc2626';
        
        notification.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            background: ${bgColor};
            color: white;
            padding: 16px 24px;
            border-radius: var(--radius);
            box-shadow: var(--shadow-lg);
            z-index: 1000;
            animation: slideInRight 0.3s ease-out;
            max-width: 300px;
            word-wrap: break-word;
            border-left: 4px solid rgba(255,255,255,0.3);
        `;
        notification.textContent = message;
        
        document.body.appendChild(notification);
        
        // Remove after 5 seconds for crisis, 3 seconds for others
        const timeout = type === 'crisis' ? 5000 : 3000;
        setTimeout(() => {
            notification.style.animation = 'slideOutRight 0.3s ease-in';
            setTimeout(() => {
                if (notification.parentNode) {
                    notification.parentNode.removeChild(notification);
                }
            }, 300);
        }, timeout);
    }
}

// Add notification animations
const style = document.createElement('style');
style.textContent = `
    @keyframes slideInRight {
        from {
            transform: translateX(100%);
            opacity: 0;
        }
        to {
            transform: translateX(0);
            opacity: 1;
        }
    }
    
    @keyframes slideOutRight {
        from {
            transform: translateX(0);
            opacity: 1;
        }
        to {
            transform: translateX(100%);
            opacity: 0;
        }
    }
`;
document.head.appendChild(style);

// Initialize the app when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    console.log('🚀 DOM loaded, initializing CompanionChat...');
    
    // Add a small delay to ensure all elements are rendered
    setTimeout(() => {
        try {
            // Check if critical elements exist before initializing
            const messageInput = document.getElementById('messageInput');
            const sendBtn = document.getElementById('sendBtn');
            
            if (!messageInput) {
                console.error('❌ CRITICAL: messageInput element not found!');
                showErrorMessage('Input field not found. Please refresh the page.');
                return;
            }
            
            if (!sendBtn) {
                console.error('❌ CRITICAL: sendBtn element not found!');
                showErrorMessage('Send button not found. Please refresh the page.');
                return;
            }
            
            console.log('✅ Critical elements found, proceeding with initialization');
            
            window.app = new CompanionChat();
            console.log('✅ CompanionChat initialized successfully');
            console.log('📝 Message input element:', window.app.messageInput);
            console.log('🔘 Send button element:', window.app.sendBtn);
            
            // Test if elements are working
            if (window.app.messageInput && window.app.sendBtn) {
                console.log('✅ All elements found and ready');
                
                // Add a simple test to verify input is working
                window.app.messageInput.addEventListener('focus', () => {
                    console.log('✅ Input field is responsive');
                });
                
                // Show success message
                setTimeout(() => {
                    if (window.app.showNotification) {
                        window.app.showNotification('Chatbot ready! You can start typing.', 'success');
                    }
                }, 1000);
                
            } else {
                console.error('❌ Some elements are missing after initialization!');
                console.error('messageInput:', window.app.messageInput);
                console.error('sendBtn:', window.app.sendBtn);
                showErrorMessage('Some interface elements failed to initialize. Please refresh the page.');
            }
            
        } catch (error) {
            console.error('❌ Error initializing CompanionChat:', error);
            console.error('Stack trace:', error.stack);
            
            showErrorMessage(`Initialization failed: ${error.message}. Please refresh the page or try a different browser.`);
        }
    }, 100); // Small delay to ensure DOM is fully rendered
});

// Function to show error messages to user
function showErrorMessage(message) {
    const errorDiv = document.createElement('div');
    errorDiv.style.cssText = `
        position: fixed;
        top: 20px;
        left: 50%;
        transform: translateX(-50%);
        background: #dc3545;
        color: white;
        padding: 20px 30px;
        border-radius: 8px;
        z-index: 9999;
        box-shadow: 0 4px 12px rgba(0,0,0,0.3);
        max-width: 500px;
        text-align: center;
        font-family: Arial, sans-serif;
    `;
    
    errorDiv.innerHTML = `
        <h3 style="margin: 0 0 10px 0;">⚠️ Application Error</h3>
        <p style="margin: 0 0 15px 0;">${message}</p>
        <button onclick="location.reload()" style="
            background: white;
            color: #dc3545;
            border: none;
            padding: 8px 16px;
            border-radius: 4px;
            cursor: pointer;
            font-weight: bold;
        ">Refresh Page</button>
    `;
    
    document.body.appendChild(errorDiv);
    
    // Auto-remove after 10 seconds
    setTimeout(() => {
        if (errorDiv.parentNode) {
            errorDiv.parentNode.removeChild(errorDiv);
        }
    }, 10000);
}

// Fallback input handler in case main app fails
window.addEventListener('load', () => {
    // Wait a bit to see if main app initialized
    setTimeout(() => {
        if (!window.app) {
            console.log('🔄 Main app not initialized, setting up fallback...');
            setupFallbackInput();
        }
    }, 2000);
});

function setupFallbackInput() {
    const messageInput = document.getElementById('messageInput');
    const sendBtn = document.getElementById('sendBtn');
    
    if (!messageInput || !sendBtn) {
        console.error('❌ Fallback: Critical elements not found');
        return;
    }
    
    console.log('🔄 Setting up fallback input handlers...');
    
    // Initialize socket for fallback
    let fallbackSocket;
    try {
        fallbackSocket = io();
        const userId = 'fallback-user-' + Math.random().toString(36).substring(2, 11);
        
        fallbackSocket.on('connect', () => {
            console.log('✅ Fallback socket connected');
            fallbackSocket.emit('join', userId);
        });
        
        fallbackSocket.on('bot_response', (response) => {
            console.log('🤖 Fallback: Bot response received');
            displayFallbackMessage(response.message, 'bot');
        });
        
    } catch (error) {
        console.error('❌ Fallback socket failed:', error);
    }
    
    // Simple send function
    function sendFallbackMessage() {
        const message = messageInput.value.trim();
        if (!message) return;
        
        console.log('📤 Fallback: Sending message:', message);
        
        // Display user message
        displayFallbackMessage(message, 'user');
        messageInput.value = '';
        
        // Send to server
        if (fallbackSocket && fallbackSocket.connected) {
            fallbackSocket.emit('message', {
                message: message,
                userId: userId
            });
        } else {
            displayFallbackMessage('Connection error. Please refresh the page.', 'error');
        }
    }
    
    // Bind events
    sendBtn.addEventListener('click', sendFallbackMessage);
    messageInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            sendFallbackMessage();
        }
    });
    
    console.log('✅ Fallback input handlers ready');
    
    // Show fallback notification
    const notification = document.createElement('div');
    notification.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        background: #ffc107;
        color: #212529;
        padding: 15px 20px;
        border-radius: 6px;
        z-index: 9999;
        box-shadow: 0 4px 8px rgba(0,0,0,0.2);
    `;
    notification.innerHTML = `
        <strong>⚠️ Fallback Mode</strong><br>
        Basic input is working. Some features may be limited.
    `;
    document.body.appendChild(notification);
    
    setTimeout(() => {
        if (notification.parentNode) {
            notification.parentNode.removeChild(notification);
        }
    }, 5000);
}

function displayFallbackMessage(message, type) {
    const chatMessages = document.getElementById('chatMessages');
    if (!chatMessages) return;
    
    // Remove welcome message if it exists
    const welcomeMessage = chatMessages.querySelector('.welcome-message');
    if (welcomeMessage) {
        welcomeMessage.remove();
    }
    
    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${type}`;
    
    const avatar = document.createElement('div');
    avatar.className = 'message-avatar';
    if (type === 'user') {
        avatar.innerHTML = '<i class="fas fa-user"></i>';
    } else if (type === 'error') {
        avatar.innerHTML = '<i class="fas fa-exclamation-triangle"></i>';
    } else {
        avatar.innerHTML = '<i class="fas fa-heart"></i>';
    }
    
    const content = document.createElement('div');
    content.className = 'message-content';
    
    const text = document.createElement('p');
    text.className = 'message-text';
    text.textContent = message;
    
    const time = document.createElement('div');
    time.className = 'message-time';
    time.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    
    content.appendChild(text);
    content.appendChild(time);
    messageDiv.appendChild(avatar);
    messageDiv.appendChild(content);
    
    chatMessages.appendChild(messageDiv);
    chatMessages.scrollTop = chatMessages.scrollHeight;
}