// ============================================================================
// ENHANCED WORDLIST GENERATOR PRO - PROFESSIONAL VERSION
// ============================================================================

// Global state management
const AppState = {
    isGenerating: false,
    isDownloading: false,
    currentWordCount: 0,
    generatedWords: [],
    worker: null,
    workerReady: false,
    generationMode: null, // 'basic', 'advanced', 'crawl'
    
    // UI elements
    elements: {
        // Basic tab
        basicProgress: null,
        basicProgressText: null,
        basicProgressFill: null,
        basicSpinner: null,
        generateBasicBtn: null,
        downloadBasicBtn: null,
        stopBasicBtn: null,
        basicPreview: null,
        
        // Advanced tab
        advancedProgress: null,
        advancedProgressText: null,
        advancedProgressFill: null,
        advancedSpinner: null,
        generateAdvancedBtn: null,
        downloadAdvancedBtn: null,
        stopAdvancedBtn: null,
        advancedPreview: null,
        
        // Crawler tab
        crawlProgress: null,
        crawlProgressText: null,
        crawlProgressFill: null,
        crawlSpinner: null,
        crawlBtn: null,
        downloadCrawlBtn: null,
        stopCrawlBtn: null,
        crawlPreview: null
    }
};

// Configuration constants
const CONFIG = {
    CHUNK_SIZE: 1000,
    PREVIEW_LIMIT: 100,
    MAX_SAFE_WORDS: 1000000,
    THROTTLE_DELAY: 300,
    NOTIFICATION_DURATION: 5000
};

// Initialize the application
document.addEventListener('DOMContentLoaded', function() {
    initializeApp();
});

/**
 * Initialize the application
 */
function initializeApp() {
    console.log('🚀 Initializing Wordlist Generator Pro...');
    
    // Cache DOM elements
    cacheElements();
    
    // Initialize Web Worker
    initializeWorker();
    
    // Add event listeners
    addEventListeners();
    
    // Show initial status
    showNotification('Application ready', 'success');
    
    console.log('✅ Wordlist Generator Pro initialized');
}

/**
 * Cache DOM elements for better performance
 */
function cacheElements() {
    const elements = AppState.elements;
    
    // Basic tab elements
    elements.basicProgress = document.getElementById('basic-progress');
    elements.basicProgressText = document.getElementById('basic-progress-text');
    elements.basicProgressFill = document.getElementById('basic-progress-fill');
    elements.basicSpinner = document.getElementById('basic-spinner');
    elements.generateBasicBtn = document.getElementById('generate-basic-btn');
    elements.downloadBasicBtn = document.getElementById('download-basic-btn');
    elements.stopBasicBtn = document.getElementById('stop-basic-btn');
    elements.basicPreview = document.getElementById('preview-area');
    
    // Advanced tab elements
    elements.advancedProgress = document.getElementById('advanced-progress');
    elements.advancedProgressText = document.getElementById('advanced-progress-text');
    elements.advancedProgressFill = document.getElementById('advanced-progress-fill');
    elements.advancedSpinner = document.getElementById('advanced-spinner');
    elements.generateAdvancedBtn = document.getElementById('generate-advanced-btn');
    elements.downloadAdvancedBtn = document.getElementById('download-advanced-btn');
    elements.stopAdvancedBtn = document.getElementById('stop-advanced-btn');
    elements.advancedPreview = document.getElementById('advanced-preview');
    
    // Crawler tab elements
    elements.crawlProgress = document.getElementById('crawl-progress');
    elements.crawlProgressText = document.getElementById('crawl-progress-text');
    elements.crawlProgressFill = document.getElementById('crawl-progress-fill');
    elements.crawlSpinner = document.getElementById('crawl-spinner');
    elements.crawlBtn = document.getElementById('crawl-btn');
    elements.downloadCrawlBtn = document.getElementById('download-crawl-btn');
    elements.stopCrawlBtn = document.getElementById('stop-crawl-btn');
    elements.crawlPreview = document.getElementById('crawl-preview');
}

/**
 * Initialize Web Worker
 */
function initializeWorker() {
    if (typeof Worker === 'undefined') {
        console.warn('Web Workers not supported, using main thread fallback');
        AppState.workerReady = false;
        return;
    }

    try {
        AppState.worker = new Worker('wordlist-worker.js');
        
        AppState.worker.onmessage = handleWorkerMessage;
        AppState.worker.onerror = handleWorkerError;
        
        // Test worker connection
        AppState.worker.postMessage({ type: 'PING' });
        
    } catch (error) {
        console.error('Failed to initialize worker:', error);
        AppState.workerReady = false;
        showNotification('Web Worker failed to initialize', 'warning');
    }
}

/**
 * Handle worker messages
 */
function handleWorkerMessage(event) {
    const { type, data, error } = event.data;
    
    switch (type) {
        case 'PONG':
            AppState.workerReady = true;
            console.log('✅ Web Worker ready');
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
    showNotification('Web Worker error occurred', 'error');
    AppState.workerReady = false;
}

/**
 * Handle words chunk from worker
 */
function handleWordsChunk(data) {
    const { words, totalWords, isComplete } = data;
    
    // Update word count
    AppState.currentWordCount = totalWords;
    AppState.generatedWords.push(...words);
    
    // Update progress bar
    updateProgressBar(AppState.generationMode, totalWords);
    
    // Update preview
    updatePreview(AppState.generationMode, words, isComplete);
    
    // Update status
    const statusText = `Generated ${totalWords.toLocaleString()} words...`;
    updateProgressText(AppState.generationMode, statusText);
}

/**
 * Handle generation complete
 */
function handleGenerationComplete(data) {
    const { totalWords } = data;
    
    AppState.isGenerating = false;
    hideProgressBar(AppState.generationMode);
    hideStopButton(AppState.generationMode);
    showGenerateButton(AppState.generationMode);
    enableDownloadButton(AppState.generationMode);
    
    const statusText = `Complete! Generated ${totalWords.toLocaleString()} words`;
    updateProgressText(AppState.generationMode, statusText);
    
    showNotification(`Generation complete: ${totalWords.toLocaleString()} words`, 'success');
    console.log(`✅ Generation complete: ${totalWords.toLocaleString()} words`);
}

/**
 * Handle generation stopped
 */
function handleGenerationStopped() {
    AppState.isGenerating = false;
    hideProgressBar(AppState.generationMode);
    hideStopButton(AppState.generationMode);
    showGenerateButton(AppState.generationMode);
    
    updateProgressText(AppState.generationMode, 'Generation stopped');
    showNotification('Generation stopped by user', 'warning');
    console.log('⏹️ Generation stopped by user');
}

/**
 * Handle generation error
 */
function handleGenerationError(error) {
    AppState.isGenerating = false;
    hideProgressBar(AppState.generationMode);
    hideStopButton(AppState.generationMode);
    showGenerateButton(AppState.generationMode);
    
    updateProgressText(AppState.generationMode, `Error: ${error}`);
    showNotification(`Generation error: ${error}`, 'error');
    console.error('❌ Generation error:', error);
}

/**
 * Add event listeners
 */
function addEventListeners() {
    // Basic tab inputs
    const basicInputs = ['base-words', 'additional-keywords', 'target-name', 'prefix', 'suffix'];
    basicInputs.forEach(id => {
        const element = document.getElementById(id);
        if (element) {
            element.addEventListener('input', throttle(() => {
                if (AppState.generationMode === 'basic') {
                    autoGenerateBasic();
                }
            }, CONFIG.THROTTLE_DELAY));
        }
    });

    // Advanced tab inputs
    const advancedInputs = ['advanced-base-words', 'advanced-keywords', 'advanced-target-name'];
    advancedInputs.forEach(id => {
        const element = document.getElementById(id);
        if (element) {
            element.addEventListener('input', throttle(() => {
                if (AppState.generationMode === 'advanced') {
                    autoGenerateAdvanced();
                }
            }, CONFIG.THROTTLE_DELAY));
        }
    });

    // Numbers-only toggle
    const numbersOnlyCheckbox = document.getElementById('numbers-only');
    if (numbersOnlyCheckbox) {
        numbersOnlyCheckbox.addEventListener('change', function() {
            const inputs = document.getElementById('numbers-only-inputs');
            if (inputs) {
                inputs.style.display = this.checked ? 'flex' : 'none';
            }
        });
    }

    // Stop buttons
    const stopButtons = document.querySelectorAll('[id$="-btn"]');
    stopButtons.forEach(button => {
        if (button.id.includes('stop')) {
            button.addEventListener('click', stopGeneration);
        }
    });
}

/**
 * Throttle function to limit function calls
 */
function throttle(func, delay) {
    let timeoutId;
    let lastExecTime = 0;
    
    return function (...args) {
        const currentTime = Date.now();
        
        if (currentTime - lastExecTime > delay) {
            func.apply(this, args);
            lastExecTime = currentTime;
        } else {
            clearTimeout(timeoutId);
            timeoutId = setTimeout(() => {
                func.apply(this, args);
                lastExecTime = Date.now();
            }, delay - (currentTime - lastExecTime));
        }
    };
}

/**
 * Start basic wordlist generation
 */
function generateBasicWordlist() {
    if (AppState.isGenerating) {
        showNotification('Generation already in progress', 'warning');
        return;
    }

    AppState.generationMode = 'basic';
    const inputs = readBasicInputs();
    
    if (!validateBasicInputs(inputs)) {
        return;
    }

    startGeneration('basic', inputs);
}

/**
 * Start advanced wordlist generation
 */
function generateAdvancedWordlist() {
    if (AppState.isGenerating) {
        showNotification('Generation already in progress', 'warning');
        return;
    }

    AppState.generationMode = 'advanced';
    const inputs = readAdvancedInputs();
    
    if (!validateAdvancedInputs(inputs)) {
        return;
    }

    startGeneration('advanced', inputs);
}

/**
 * Start generation process
 */
function startGeneration(mode, inputs) {
    // Reset state
    AppState.isGenerating = true;
    AppState.currentWordCount = 0;
    AppState.generatedWords = [];
    
    // Update UI
    showProgressBar(mode);
    showStopButton(mode);
    hideGenerateButton(mode);
    disableDownloadButton(mode);
    
    updateProgressText(mode, 'Starting generation...');
    
    // Start generation
    if (AppState.worker && AppState.workerReady) {
        // Use Web Worker
        AppState.worker.postMessage({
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
    if (!AppState.isGenerating) return;
    
    if (AppState.worker && AppState.workerReady) {
        AppState.worker.postMessage({ type: 'STOP_GENERATION' });
    } else {
        // Stop main thread generation
        AppState.isGenerating = false;
        handleGenerationStopped();
    }
}

/**
 * Fallback main thread generation
 */
async function startMainThreadGeneration(mode, inputs) {
    try {
        let words = [];
        
        if (mode === 'basic') {
            words = generateBasicWordlistSync(inputs);
        } else if (mode === 'advanced') {
            words = generateAdvancedWordlistSync(inputs);
        }
        
        // Simulate chunked processing
        for (let i = 0; i < words.length; i += CONFIG.CHUNK_SIZE) {
            if (!AppState.isGenerating) break;
            
            const chunk = words.slice(i, i + CONFIG.CHUNK_SIZE);
            const totalWords = i + chunk.length;
            
            handleWordsChunk({
                words: chunk,
                totalWords: totalWords,
                isComplete: totalWords >= words.length
            });
            
            // Allow UI to update
            await new Promise(resolve => setTimeout(resolve, 10));
        }
        
        if (AppState.isGenerating) {
            handleGenerationComplete({ totalWords: words.length });
        }
        
    } catch (error) {
        handleGenerationError(error.message);
    }
}

/**
 * Generate basic wordlist synchronously (fallback)
 */
function generateBasicWordlistSync(inputs) {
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
        
        if (inputs.leetspeak) {
            words.push(...applyLeetspeak(baseWords));
        }
        
        // Add numbers 0-99
        if (inputs.appendNumbers) {
            for (const word of baseWords) {
                for (let i = 0; i <= 99; i++) {
                    words.push(word + i.toString().padStart(2, '0'));
                }
            }
        }
        
        // Add years 1900-2100
        if (inputs.appendYears) {
            for (const word of baseWords) {
                for (let year = 1900; year <= 2100; year++) {
                    words.push(word + year);
                }
            }
        }
        
        // Add current date
        if (inputs.appendDate) {
            const now = new Date();
            const year = now.getFullYear();
            const month = (now.getMonth() + 1).toString().padStart(2, '0');
            const day = now.getDate().toString().padStart(2, '0');
            
            for (const word of baseWords) {
                words.push(word + year);
                words.push(word + year + month);
                words.push(word + year + month + day);
            }
        }
        
        // Add prefix/suffix
        if (inputs.prefix) {
            words.push(...baseWords.map(w => inputs.prefix + w));
        }
        if (inputs.suffix) {
            words.push(...baseWords.map(w => w + inputs.suffix));
        }
    }
    
    return [...new Set(words)]; // Remove duplicates
}

/**
 * Generate advanced wordlist synchronously (fallback)
 */
function generateAdvancedWordlistSync(inputs) {
    // This would contain the advanced generation logic
    // For now, use basic generation as fallback
    return generateBasicWordlistSync(inputs);
}

/**
 * Read basic inputs
 */
function readBasicInputs() {
    return {
        baseWords: document.getElementById('base-words').value.trim(),
        additionalKeywords: document.getElementById('additional-keywords').value.trim(),
        targetName: document.getElementById('target-name').value.trim(),
        capitalizeFirst: document.getElementById('capitalize-first').checked,
        leetspeak: document.getElementById('leetspeak').checked,
        appendNumbers: document.getElementById('append-numbers').checked,
        appendYears: document.getElementById('append-years').checked,
        appendDate: document.getElementById('append-date').checked,
        prefix: document.getElementById('prefix').value.trim(),
        suffix: document.getElementById('suffix').value.trim(),
        numbersOnly: document.getElementById('numbers-only').checked,
        minDigits: parseInt(document.getElementById('min-digits').value) || 1,
        maxDigits: parseInt(document.getElementById('max-digits').value) || 4
    };
}

/**
 * Read advanced inputs
 */
function readAdvancedInputs() {
    return {
        baseWords: document.getElementById('advanced-base-words').value.trim(),
        additionalKeywords: document.getElementById('advanced-keywords').value.trim(),
        targetName: document.getElementById('advanced-target-name').value.trim(),
        patternTemplate: document.getElementById('pattern-template').value.trim(),
        regexFilter: document.getElementById('regex-filter').value.trim(),
        customLeetspeak: document.getElementById('custom-leetspeak').value.trim(),
        shuffleWords: document.getElementById('shuffle-words').checked,
        generateCombinations: document.getElementById('generate-combinations').checked,
        generatePermutations: document.getElementById('generate-permutations').checked,
        combinationLength: parseInt(document.getElementById('combination-length').value) || 2,
        multiplePrefixes: document.getElementById('multiple-prefixes').value.trim(),
        multipleSuffixes: document.getElementById('multiple-suffixes').value.trim()
    };
}

/**
 * Validate basic inputs
 */
function validateBasicInputs(inputs) {
    if (inputs.numbersOnly) {
        if (inputs.minDigits > inputs.maxDigits) {
            showNotification('Min digits cannot be greater than Max digits', 'error');
            return false;
        }
    } else {
        if (!inputs.baseWords && !inputs.additionalKeywords && !inputs.targetName) {
            showNotification('Please enter at least one base word, keyword, or target name', 'warning');
            return false;
        }
    }
    return true;
}

/**
 * Validate advanced inputs
 */
function validateAdvancedInputs(inputs) {
    if (!inputs.baseWords && !inputs.additionalKeywords && !inputs.targetName) {
        showNotification('Please enter at least one base word, keyword, or target name', 'warning');
        return false;
    }
    
    if (inputs.regexFilter) {
        try {
            new RegExp(inputs.regexFilter);
        } catch (error) {
            showNotification('Invalid regex pattern', 'error');
            return false;
        }
    }
    
    return true;
}

/**
 * Update progress bar
 */
function updateProgressBar(mode, totalWords) {
    const progressFill = mode === 'basic' ? 
        AppState.elements.basicProgressFill : 
        AppState.elements.advancedProgressFill;
    
    if (progressFill) {
        const progress = Math.min(100, (totalWords / 10000) * 100);
        progressFill.style.width = `${progress}%`;
    }
}

/**
 * Update progress text
 */
function updateProgressText(mode, text) {
    const progressText = mode === 'basic' ? 
        AppState.elements.basicProgressText : 
        AppState.elements.advancedProgressText;
    
    if (progressText) {
        progressText.textContent = text;
    }
}

/**
 * Update preview
 */
function updatePreview(mode, newWords, isComplete) {
    const preview = mode === 'basic' ? 
        AppState.elements.basicPreview : 
        AppState.elements.advancedPreview;
    
    if (preview) {
        // Keep only first N words for preview
        const previewWords = AppState.generatedWords.slice(0, CONFIG.PREVIEW_LIMIT);
        
        let previewText = `Generated ${AppState.currentWordCount.toLocaleString()} words total.\n\n`;
        previewText += `Preview (first ${Math.min(CONFIG.PREVIEW_LIMIT, AppState.currentWordCount)} words):\n\n`;
        previewText += previewWords.join('\n');
        
        if (AppState.currentWordCount > CONFIG.PREVIEW_LIMIT) {
            previewText += `\n\n... and ${(AppState.currentWordCount - CONFIG.PREVIEW_LIMIT).toLocaleString()} more words`;
        }
        
        preview.textContent = previewText;
    }
}

/**
 * Show progress bar
 */
function showProgressBar(mode) {
    const progress = mode === 'basic' ? 
        AppState.elements.basicProgress : 
        AppState.elements.advancedProgress;
    
    if (progress) {
        progress.classList.add('show');
    }
}

/**
 * Hide progress bar
 */
function hideProgressBar(mode) {
    const progress = mode === 'basic' ? 
        AppState.elements.basicProgress : 
        AppState.elements.advancedProgress;
    
    if (progress) {
        progress.classList.remove('show');
    }
}

/**
 * Show stop button
 */
function showStopButton(mode) {
    const stopBtn = mode === 'basic' ? 
        AppState.elements.stopBasicBtn : 
        AppState.elements.stopAdvancedBtn;
    
    if (stopBtn) {
        stopBtn.style.display = 'inline-block';
    }
}

/**
 * Hide stop button
 */
function hideStopButton(mode) {
    const stopBtn = mode === 'basic' ? 
        AppState.elements.stopBasicBtn : 
        AppState.elements.stopAdvancedBtn;
    
    if (stopBtn) {
        stopBtn.style.display = 'none';
    }
}

/**
 * Show generate button
 */
function showGenerateButton(mode) {
    const generateBtn = mode === 'basic' ? 
        AppState.elements.generateBasicBtn : 
        AppState.elements.generateAdvancedBtn;
    
    if (generateBtn) {
        generateBtn.disabled = false;
        const spinner = mode === 'basic' ? 
            AppState.elements.basicSpinner : 
            AppState.elements.advancedSpinner;
        if (spinner) {
            spinner.style.display = 'none';
        }
    }
}

/**
 * Hide generate button
 */
function hideGenerateButton(mode) {
    const generateBtn = mode === 'basic' ? 
        AppState.elements.generateBasicBtn : 
        AppState.elements.generateAdvancedBtn;
    
    if (generateBtn) {
        generateBtn.disabled = true;
        const spinner = mode === 'basic' ? 
            AppState.elements.basicSpinner : 
            AppState.elements.advancedSpinner;
        if (spinner) {
            spinner.style.display = 'inline-block';
        }
    }
}

/**
 * Enable download button
 */
function enableDownloadButton(mode) {
    const downloadBtn = mode === 'basic' ? 
        AppState.elements.downloadBasicBtn : 
        AppState.elements.downloadAdvancedBtn;
    
    if (downloadBtn) {
        downloadBtn.disabled = false;
    }
}

/**
 * Disable download button
 */
function disableDownloadButton(mode) {
    const downloadBtn = mode === 'basic' ? 
        AppState.elements.downloadBasicBtn : 
        AppState.elements.downloadAdvancedBtn;
    
    if (downloadBtn) {
        downloadBtn.disabled = true;
    }
}

/**
 * Download basic wordlist
 */
function downloadBasicWordlist() {
    downloadWordlist('basic_wordlist');
}

/**
 * Download advanced wordlist
 */
function downloadAdvancedWordlist() {
    downloadWordlist('advanced_wordlist');
}

/**
 * Download wordlist
 */
function downloadWordlist(filename = 'wordlist') {
    if (AppState.generatedWords.length === 0) {
        showNotification('No wordlist generated yet', 'warning');
        return;
    }
    
    if (AppState.isDownloading) {
        showNotification('Download already in progress', 'warning');
        return;
    }
    
    AppState.isDownloading = true;
    showNotification('Starting download...', 'info');
    
    try {
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
        const finalFilename = `${filename}_${timestamp}.txt`;
        
        // Create and download file
        const content = AppState.generatedWords.join('\n');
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
        
        showNotification(`Downloaded ${AppState.generatedWords.length.toLocaleString()} words`, 'success');
        
    } catch (error) {
        console.error('Download error:', error);
        showNotification('Download failed', 'error');
    } finally {
        AppState.isDownloading = false;
    }
}

/**
 * Auto-generate basic wordlist on input change
 */
function autoGenerateBasic() {
    if (AppState.isGenerating) return;
    
    const inputs = readBasicInputs();
    if (validateBasicInputs(inputs)) {
        generateBasicWordlist();
    }
}

/**
 * Auto-generate advanced wordlist on input change
 */
function autoGenerateAdvanced() {
    if (AppState.isGenerating) return;
    
    const inputs = readAdvancedInputs();
    if (validateAdvancedInputs(inputs)) {
        generateAdvancedWordlist();
    }
}

/**
 * Apply leetspeak transformation
 */
function applyLeetspeak(words) {
    const leetspeakMap = {
        'a': ['@', '4'],
        'e': ['3'],
        'i': ['1', '!'],
        'o': ['0'],
        's': ['$', '5'],
        't': ['7'],
        'l': ['1']
    };
    
    const result = [];
    
    for (const word of words) {
        result.push(word);
        
        // Apply leetspeak substitutions
        for (const [char, replacements] of Object.entries(leetspeakMap)) {
            for (const replacement of replacements) {
                if (word.includes(char)) {
                    result.push(word.replace(new RegExp(char, 'g'), replacement));
                }
            }
        }
    }
    
    return result;
}

/**
 * Show notification
 */
function showNotification(message, type = 'info', duration = CONFIG.NOTIFICATION_DURATION) {
    const container = document.getElementById('notification-container');
    if (!container) return;
    
    const notification = document.createElement('div');
    notification.className = `notification ${type}`;
    notification.textContent = message;
    
    container.appendChild(notification);
    
    // Show notification
    setTimeout(() => notification.classList.add('show'), 100);
    
    // Hide notification
    setTimeout(() => {
        notification.classList.remove('show');
        setTimeout(() => {
            if (container.contains(notification)) {
                container.removeChild(notification);
            }
        }, 300);
    }, duration);
}

/**
 * Stop basic generation
 */
function stopBasicGeneration() {
    stopGeneration();
}

/**
 * Stop advanced generation
 */
function stopAdvancedGeneration() {
    stopGeneration();
}

// Global error handler
window.addEventListener('error', function(e) {
    showNotification(`Error: ${e.message}`, 'error');
});

// Cleanup on page unload
window.addEventListener('beforeunload', function() {
    if (AppState.worker) {
        AppState.worker.terminate();
    }
});

console.log('📦 Wordlist Generator Pro loaded');

