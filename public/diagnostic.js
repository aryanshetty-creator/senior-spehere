// Diagnostic script to test input functionality
console.log('🔍 Diagnostic script loaded');

// Wait for DOM to be ready
document.addEventListener('DOMContentLoaded', function() {
    console.log('📄 DOM Content Loaded');
    
    // Test element access
    const messageInput = document.getElementById('messageInput');
    const sendBtn = document.getElementById('sendBtn');
    
    console.log('🔍 Element check:');
    console.log('  messageInput:', messageInput);
    console.log('  sendBtn:', sendBtn);
    
    if (messageInput) {
        console.log('✅ messageInput found');
        console.log('  - tagName:', messageInput.tagName);
        console.log('  - type:', messageInput.type);
        console.log('  - placeholder:', messageInput.placeholder);
        
        // Test input functionality
        messageInput.addEventListener('input', function() {
            console.log('📝 Input event fired, value:', this.value);
        });
        
        messageInput.addEventListener('keypress', function(e) {
            console.log('⌨️ Keypress event fired, key:', e.key);
        });
        
        // Test setting value
        setTimeout(() => {
            messageInput.value = 'Test input';
            console.log('✅ Set test value:', messageInput.value);
        }, 1000);
        
    } else {
        console.error('❌ messageInput not found');
    }
    
    if (sendBtn) {
        console.log('✅ sendBtn found');
        console.log('  - tagName:', sendBtn.tagName);
        console.log('  - innerHTML:', sendBtn.innerHTML);
        
        // Test click functionality
        sendBtn.addEventListener('click', function() {
            console.log('🖱️ Send button clicked');
        });
        
    } else {
        console.error('❌ sendBtn not found');
    }
    
    // Test Socket.IO
    if (typeof io !== 'undefined') {
        console.log('✅ Socket.IO available');
        try {
            const socket = io();
            console.log('✅ Socket created');
            
            socket.on('connect', () => {
                console.log('✅ Socket connected');
            });
            
            socket.on('disconnect', () => {
                console.log('❌ Socket disconnected');
            });
            
        } catch (error) {
            console.error('❌ Socket error:', error);
        }
    } else {
        console.error('❌ Socket.IO not available');
    }
});

// Also test when window loads
window.addEventListener('load', function() {
    console.log('🌐 Window loaded');
    
    // Test if CompanionChat class exists
    if (typeof CompanionChat !== 'undefined') {
        console.log('✅ CompanionChat class available');
    } else {
        console.error('❌ CompanionChat class not available');
    }
    
    // Test if app instance exists
    if (typeof window.app !== 'undefined') {
        console.log('✅ App instance available');
        console.log('  - messageInput:', window.app.messageInput);
        console.log('  - sendBtn:', window.app.sendBtn);
    } else {
        console.error('❌ App instance not available');
    }
});