// ============================================================================
// WEB WORKER INTEGRATION FOR STREAMING WORDLIST GENERATOR
// ============================================================================

// Global state
let worker = null;
let isGenerating = false;
let isDownloading = false;
let currentWordCount = 0;
let generatedWords = [];

// Configuration
const CHUNK_SIZE = 1000;
const PREVIEW_LIMIT = 100;

/**
 * Initialize Web Worker with fallback
 */
function initializeWorker() {
    if (typeof Worker === 'undefined') {
        console.warn('Web Workers not supported, using main thread');
        return false;
    }

    try {
        worker = new Worker('wordlist-worker.js');
        
        worker.onmessage = handleWorkerMessage;
        worker.onerror = handleWorkerError;
        
        // Test worker connection
        worker.postMessage({ type: 'PING' });
        return true;
        
    } catch (error) {
        console.error('Failed to initialize worker:', error);
        return false;
    }
}

/**
 * Handle worker messages
 */
function handleWorkerMessage(event) {
    const { type, data, error } = event.data;
    
    switch (type) {
        case 'PONG':
            updateStatus('Worker ready', 'success');
            break;
            
        case 'WORDS_CHUNK':
            handleWordsChunk(data);
            break;
            
        case 'GENERATION_COMPLETE':
            handleGenerationComplete(data);
            break;
            
        case 'GENERATION_STOPPED':
            handleGenerationStopped();
            break;
            
        case 'GENERATION_ERROR':
            handleGenerationError(error);
            break;
    }
}

/**
 * Handle worker errors
 */
function handleWorkerError(error) {
    console.error('Worker error:', error);
    updateStatus('Worker error', 'error');
    isGenerating = false;
}

/**
 * Handle words chunk from worker
 */
function handleWordsChunk(data) {
    const { words, totalWords, isComplete } = data;
    
    // Update word count
    currentWordCount = totalWords;
    generatedWords.push(...words);
    
    // Update progress bar
    updateProgressBar(totalWords);
    
    // Update preview (keep only first N words)
    updatePreview(words, isComplete);
    
    // Update status
    updateStatus(`Generated ${totalWords.toLocaleString()} words...`, 'info');
}

/**
 * Handle generation complete
 */
function handleGenerationComplete(data) {
    const { totalWords } = data;
    
    isGenerating = false;
    hideProgressBar();
    hideStopButton();
    
    updateStatus(`Complete! Generated ${totalWords.toLocaleString()} words`, 'success');
    console.log(`Generation complete: ${totalWords.toLocaleString()} words`);
}

/**
 * Handle generation stopped
 */
function handleGenerationStopped() {
    isGenerating = false;
    hideProgressBar();
    hideStopButton();
    
    updateStatus('Generation stopped', 'warning');
    console.log('Generation stopped by user');
}

/**
 * Handle generation error
 */
function handleGenerationError(error) {
    isGenerating = false;
    hideProgressBar();
    hideStopButton();
    
    updateStatus(`Error: ${error}`, 'error');
    console.error('Generation error:', error);
}

/**
 * Start wordlist generation
 */
function startGeneration(mode, inputs) {
    if (isGenerating) {
        console.log('Generation already in progress');
        return;
    }
    
    // Reset state
    isGenerating = true;
    currentWordCount = 0;
    generatedWords = [];
    
    // Show UI elements
    showProgressBar();
    showStopButton();
    updateStatus('Starting generation...', 'info');
    
    // Start generation
    if (worker) {
        // Use Web Worker
        worker.postMessage({
            type: 'START_GENERATION',
            data: { mode, inputs }
        });
    } else {
        // Fallback to main thread
        startMainThreadGeneration(mode, inputs);
    }
}

/**
 * Stop generation
 */
function stopGeneration() {
    if (!isGenerating) return;
    
    if (worker) {
        worker.postMessage({ type: 'STOP_GENERATION' });
    } else {
        // Stop main thread generation
        isGenerating = false;
        handleGenerationStopped();
    }
}

/**
 * Fallback main thread generation
 */
async function startMainThreadGeneration(mode, inputs) {
    try {
        // Simple fallback - generate basic wordlist
        const words = generateBasicWordlist(inputs);
        
        // Simulate chunked processing
        for (let i = 0; i < words.length; i += CHUNK_SIZE) {
            if (!isGenerating) break;
            
            const chunk = words.slice(i, i + CHUNK_SIZE);
            const totalWords = i + chunk.length;
            
            handleWordsChunk({
                words: chunk,
                totalWords: totalWords,
                isComplete: totalWords >= words.length
            });
            
            // Allow UI to update
            await new Promise(resolve => setTimeout(resolve, 10));
        }
        
        if (isGenerating) {
            handleGenerationComplete({ totalWords: words.length });
        }
        
    } catch (error) {
        handleGenerationError(error.message);
    }
}

/**
 * Generate basic wordlist (fallback)
 */
function generateBasicWordlist(inputs) {
    const words = [];
    
    if (inputs.numbersOnly) {
        // Generate numbers
        for (let digits = inputs.minDigits; digits <= inputs.maxDigits; digits++) {
            for (let i = 0; i < Math.pow(10, digits); i++) {
                words.push(i.toString().padStart(digits, '0'));
            }
        }
    } else {
        // Generate from base words
        const baseWords = [];
        
        if (inputs.baseWords) {
            baseWords.push(...inputs.baseWords.split('\n').filter(w => w.trim()));
        }
        if (inputs.additionalKeywords) {
            baseWords.push(...inputs.additionalKeywords.split(',').filter(w => w.trim()));
        }
        if (inputs.targetName) {
            baseWords.push(inputs.targetName);
        }
        
        // Add base words
        words.push(...baseWords);
        
        // Add transformations
        if (inputs.capitalizeFirst) {
            words.push(...baseWords.map(w => w.charAt(0).toUpperCase() + w.slice(1)));
        }
        
        // Add numbers 0-99
        if (inputs.appendNumbers) {
            for (const word of baseWords) {
                for (let i = 0; i <= 99; i++) {
                    words.push(word + i.toString().padStart(2, '0'));
                }
            }
        }
    }
    
    return [...new Set(words)]; // Remove duplicates
}

/**
 * Update progress bar
 */
function updateProgressBar(totalWords) {
    const progressBars = document.querySelectorAll('.progress-bar');
    const progressTexts = document.querySelectorAll('.progress-text');
    
    progressBars.forEach(progressBar => {
        if (progressBar.style.display !== 'none') {
            const progress = Math.min(100, (totalWords / 10000) * 100);
            const fill = progressBar.querySelector('.progress-fill');
            if (fill) {
                fill.style.width = `${progress}%`;
            }
        }
    });
    
    progressTexts.forEach(progressText => {
        progressText.textContent = `Generated ${totalWords.toLocaleString()} words...`;
    });
}

/**
 * Update preview with new words
 */
function updatePreview(newWords, isComplete) {
    const previewAreas = document.querySelectorAll('.preview-area');
    
    previewAreas.forEach(previewArea => {
        // Keep only first N words for preview
        const previewWords = generatedWords.slice(0, PREVIEW_LIMIT);
        
        let previewText = `Generated ${currentWordCount.toLocaleString()} words total.\n\n`;
        previewText += `Preview (first ${Math.min(PREVIEW_LIMIT, currentWordCount)} words):\n\n`;
        previewText += previewWords.join('\n');
        
        if (currentWordCount > PREVIEW_LIMIT) {
            previewText += `\n\n... and ${(currentWordCount - PREVIEW_LIMIT).toLocaleString()} more words`;
        }
        
        previewArea.textContent = previewText;
    });
}

/**
 * Show progress bar
 */
function showProgressBar() {
    const progressBars = document.querySelectorAll('.progress-bar');
    progressBars.forEach(progressBar => {
        progressBar.style.display = 'block';
        progressBar.querySelector('.progress-fill').style.width = '0%';
    });
}

/**
 * Hide progress bar
 */
function hideProgressBar() {
    const progressBars = document.querySelectorAll('.progress-bar');
    progressBars.forEach(progressBar => {
        progressBar.style.display = 'none';
    });
}

/**
 * Show stop button
 */
function showStopButton() {
    const stopButtons = document.querySelectorAll('.stop-button');
    stopButtons.forEach(button => {
        button.style.display = 'inline-block';
    });
}

/**
 * Hide stop button
 */
function hideStopButton() {
    const stopButtons = document.querySelectorAll('.stop-button');
    stopButtons.forEach(button => {
        button.style.display = 'none';
    });
}

/**
 * Update status message
 */
function updateStatus(message, type = 'info') {
    const statusElements = document.querySelectorAll('.status-message');
    statusElements.forEach(element => {
        element.textContent = message;
        element.className = `status-message ${type}`;
    });
    
    console.log(`Status: ${message}`);
}

/**
 * Download generated wordlist
 */
function downloadWordlist(filename = 'wordlist') {
    if (generatedWords.length === 0) {
        alert('No wordlist generated yet');
        return;
    }
    
    if (isDownloading) {
        alert('Download already in progress');
        return;
    }
    
    isDownloading = true;
    updateStatus('Starting download...', 'info');
    
    try {
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
        const finalFilename = `${filename}_${timestamp}.txt`;
        
        // Create and download file
        const content = generatedWords.join('\n');
        const blob = new Blob([content], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        
        const link = document.createElement('a');
        link.href = url;
        link.download = finalFilename;
        link.style.display = 'none';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        
        URL.revokeObjectURL(url);
        
        updateStatus(`Downloaded ${generatedWords.length.toLocaleString()} words`, 'success');
        
    } catch (error) {
        console.error('Download error:', error);
        updateStatus('Download failed', 'error');
    } finally {
        isDownloading = false;
    }
}

/**
 * Initialize the integration
 */
function initializeWorkerIntegration() {
    // Initialize worker
    const workerSupported = initializeWorker();
    
    if (!workerSupported) {
        updateStatus('Web Workers not supported, using main thread', 'warning');
    }
    
    // Add event listeners
    addEventListeners();
    
    console.log('Web Worker integration initialized');
}

/**
 * Add event listeners
 */
function addEventListeners() {
    // Stop button
    const stopButtons = document.querySelectorAll('.stop-button');
    stopButtons.forEach(button => {
        button.addEventListener('click', stopGeneration);
    });
    
    // Download buttons
    const downloadButtons = document.querySelectorAll('button[onclick*="download"]');
    downloadButtons.forEach(button => {
        const originalOnclick = button.getAttribute('onclick');
        button.setAttribute('onclick', 'downloadWordlist()');
    });
}

/**
 * Public API functions
 */
window.startWordlistGeneration = startGeneration;
window.stopWordlistGeneration = stopGeneration;
window.downloadWordlist = downloadWordlist;

// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', initializeWorkerIntegration);

// Cleanup on page unload
window.addEventListener('beforeunload', function() {
    if (worker) {
        worker.terminate();
    }
});
