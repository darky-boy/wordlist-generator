// ============================================================================
// ENHANCED STREAMING WORDLIST GENERATOR WITH WEB WORKERS
// ============================================================================

// Global variables
let generatedWordlist = [];
let advancedWordlist = [];
let isGenerating = false;
let isDownloading = false;
let throttleTimeout = null;
let advancedThrottleTimeout = null;
let currentWorker = null;
let progressCallback = null;
let cancelGeneration = false;

// Memory safety limits
const MAX_SAFE_WORDS = 1000000;
const MAX_COMBINATION_LENGTH = 4;
const MAX_LEETSPEAK_DEPTH = 3;
const CHUNK_SIZE = 1000;
const PREVIEW_CHUNK_SIZE = 100;
const DOWNLOAD_CHUNK_SIZE = 10000;

// Web Worker management
let worker = null;
let workerReady = false;

/**
 * Initialize Web Worker
 */
function initializeWorker() {
    if (typeof Worker !== 'undefined') {
        try {
            worker = new Worker('wordlist-worker.js');
            
            worker.onmessage = function(e) {
                const { type, data, error } = e.data;
                
                switch (type) {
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
                        
                    case 'PONG':
                        workerReady = true;
                        updateWorkerStatus('ready', 'Web Worker ready');
                        break;
                }
            };
            
            worker.onerror = function(error) {
                console.error('Worker error:', error);
                workerReady = false;
                updateWorkerStatus('offline', 'Web Worker failed to initialize');
            };
            
            // Test worker
            worker.postMessage({ type: 'PING' });
            updateWorkerStatus('initializing', 'Initializing Web Worker...');
            
        } catch (error) {
            console.error('Failed to initialize worker:', error);
            workerReady = false;
            updateWorkerStatus('offline', 'Web Workers not supported');
        }
    } else {
        console.warn('Web Workers not supported, falling back to main thread');
        workerReady = false;
        updateWorkerStatus('offline', 'Web Workers not supported');
    }
}

/**
 * Handle words chunk from worker
 */
function handleWordsChunk(data) {
    const { words, totalWords, isComplete } = data;
    
    // Update progress
    updateProgress(totalWords);
    
    // Update preview with new words
    updatePreviewWithChunk(words, isComplete);
    
    // Store words for download
    if (currentWorker === 'basic') {
        generatedWordlist.push(...words);
    } else {
        advancedWordlist.push(...words);
    }
}

/**
 * Handle generation complete
 */
function handleGenerationComplete(data) {
    const { totalWords } = data;
    
    // Hide progress bar
    hideProgressBar();
    
    // Hide stop buttons
    const stopButtons = document.querySelectorAll('.stop-button');
    stopButtons.forEach(button => {
        button.style.display = 'none';
    });
    
    // Update final preview
    updateFinalPreview(totalWords);
    
    // Reset state
    isGenerating = false;
    cancelGeneration = false;
    
    console.log(`Generation complete: ${totalWords.toLocaleString()} words`);
}

/**
 * Handle generation stopped
 */
function handleGenerationStopped() {
    hideProgressBar();
    
    // Hide stop buttons
    const stopButtons = document.querySelectorAll('.stop-button');
    stopButtons.forEach(button => {
        button.style.display = 'none';
    });
    
    isGenerating = false;
    cancelGeneration = false;
    
    console.log('Generation stopped by user');
}

/**
 * Handle generation error
 */
function handleGenerationError(error) {
    console.error('Generation error:', error);
    hideProgressBar();
    isGenerating = false;
    cancelGeneration = false;
    
    alert(`Generation error: ${error}`);
}

/**
 * Update progress bar
 */
function updateProgress(totalWords) {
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
        if (progressText.textContent) {
            progressText.textContent = `Generated ${totalWords.toLocaleString()} words...`;
        }
    });
}

/**
 * Update preview with chunk
 */
function updatePreviewWithChunk(words, isComplete) {
    const previewAreas = document.querySelectorAll('.preview-area');
    
    previewAreas.forEach(previewArea => {
        const currentText = previewArea.textContent;
        const lines = currentText.split('\n');
        
        // Extract current word count
        let totalWords = 0;
        const totalMatch = currentText.match(/Generated ([\d,]+) words total/);
        if (totalMatch) {
            totalWords = parseInt(totalMatch[1].replace(/,/g, ''));
        }
        
        // Add new words to preview (keep only first 100)
        const existingWords = lines.slice(2).filter(line => line.trim() && !line.includes('...'));
        const newWords = words.slice(0, Math.max(0, 100 - existingWords.length));
        const allWords = [...existingWords, ...newWords];
        
        // Update preview text
        let previewText = `Generated ${(totalWords + words.length).toLocaleString()} words total.\n\n`;
        previewText += `Preview (first ${Math.min(100, allWords.length)} words):\n\n`;
        previewText += allWords.slice(0, 100).join('\n');
        
        if (allWords.length > 100) {
            previewText += `\n\n... and ${(allWords.length - 100).toLocaleString()} more words`;
        }
        
        previewArea.textContent = previewText;
    });
}

/**
 * Update final preview
 */
function updateFinalPreview(totalWords) {
    const progressTexts = document.querySelectorAll('.progress-text');
    progressTexts.forEach(progressText => {
        progressText.textContent = `Complete! Generated ${totalWords.toLocaleString()} words.`;
    });
}

/**
 * Hide progress bar
 */
function hideProgressBar() {
    const progressBars = document.querySelectorAll('.progress-bar');
    const progressTexts = document.querySelectorAll('.progress-text');
    
    progressBars.forEach(progressBar => {
        progressBar.style.display = 'none';
    });
    
    progressTexts.forEach(progressText => {
        progressText.textContent = '';
    });
}

/**
 * Start wordlist generation with Web Worker
 */
function startWordlistGeneration(mode, inputs) {
    if (isGenerating) {
        console.log('Generation already in progress');
        return;
    }
    
    if (!workerReady && worker) {
        console.log('Worker not ready, falling back to main thread');
        startMainThreadGeneration(mode, inputs);
        return;
    }
    
    isGenerating = true;
    cancelGeneration = false;
    
    // Clear previous results
    if (mode === 'basic') {
        generatedWordlist = [];
    } else {
        advancedWordlist = [];
    }
    
    // Show progress bar
    const progressBars = document.querySelectorAll('.progress-bar');
    progressBars.forEach(progressBar => {
        progressBar.style.display = 'block';
        progressBar.querySelector('.progress-fill').style.width = '0%';
    });
    
    // Show stop buttons
    const stopButtons = document.querySelectorAll('.stop-button');
    stopButtons.forEach(button => {
        button.style.display = 'inline-block';
    });
    
    // Start worker generation
    if (worker && workerReady) {
        currentWorker = mode;
        worker.postMessage({
            type: 'START_GENERATION',
            data: { mode, inputs }
        });
    } else {
        startMainThreadGeneration(mode, inputs);
    }
}

/**
 * Stop wordlist generation
 */
function stopWordlistGeneration() {
    if (worker && workerReady && isGenerating) {
        worker.postMessage({ type: 'STOP_GENERATION' });
    }
    cancelGeneration = true;
}

/**
 * Fallback to main thread generation
 */
async function startMainThreadGeneration(mode, inputs) {
    console.log('Using main thread generation');
    
    try {
        let wordGenerator;
        
        if (mode === 'basic') {
            wordGenerator = generateBasicWordlistAsync(inputs);
        } else {
            wordGenerator = generateAdvancedWordlistAsync(inputs);
        }
        
        let wordCount = 0;
        let chunk = [];
        
        for await (const word of wordGenerator) {
            if (cancelGeneration) {
                console.log('Generation cancelled');
                return;
            }
            
            chunk.push(word);
            wordCount++;
            
            if (chunk.length >= CHUNK_SIZE) {
                handleWordsChunk({
                    words: chunk,
                    totalWords: wordCount,
                    isComplete: false
                });
                chunk = [];
            }
        }
        
        if (chunk.length > 0) {
            handleWordsChunk({
                words: chunk,
                totalWords: wordCount,
                isComplete: true
            });
        }
        
        handleGenerationComplete({ totalWords: wordCount });
        
    } catch (error) {
        handleGenerationError(error.message);
    }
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
        keywords: document.getElementById('advanced-keywords').value.trim(),
        targetName: document.getElementById('advanced-target-name').value.trim(),
        patternTemplates: document.getElementById('pattern-templates-input').value.trim(),
        regexPattern: document.getElementById('regex-pattern').value.trim(),
        customLeetspeak: document.getElementById('custom-leetspeak-input').value.trim(),
        enableShuffle: document.getElementById('enable-shuffle').checked,
        enableCombinations: document.getElementById('enable-combinations').checked,
        enablePermutations: document.getElementById('enable-permutations').checked,
        maxCombinationLength: parseInt(document.getElementById('max-combination-length').value) || 2,
        multiplePrefixes: document.getElementById('multiple-prefixes').value.trim(),
        multipleSuffixes: document.getElementById('multiple-suffixes').value.trim(),
        capitalize: document.getElementById('advanced-capitalize').checked,
        leetspeak: document.getElementById('advanced-leetspeak').checked,
        lowercase: document.getElementById('advanced-lowercase').checked,
        uppercase: document.getElementById('advanced-uppercase').checked
    };
}

/**
 * Estimate wordlist size
 */
function estimateWordlistSize(inputs) {
    let baseWords = 0;
    
    if (inputs.baseWords) {
        baseWords += inputs.baseWords.split('\n').filter(w => w.trim()).length;
    }
    if (inputs.keywords) {
        baseWords += inputs.keywords.split(',').filter(w => w.trim()).length;
    }
    if (inputs.targetName) {
        baseWords += 1;
    }
    
    if (baseWords === 0) return 0;
    
    let estimatedSize = baseWords;
    
    if (inputs.leetspeak) {
        estimatedSize *= 3;
    }
    
    if (inputs.capitalize) {
        estimatedSize *= 2;
    }
    
    const prefixCount = inputs.multiplePrefixes ? 
        inputs.multiplePrefixes.split('\n').filter(p => p.trim()).length : 0;
    const suffixCount = inputs.multipleSuffixes ? 
        inputs.multipleSuffixes.split('\n').filter(s => s.trim()).length : 0;
    
    if (prefixCount > 0 || suffixCount > 0) {
        estimatedSize *= (1 + prefixCount + suffixCount + (prefixCount * suffixCount));
    }
    
    if (inputs.enableCombinations || inputs.enablePermutations) {
        const maxLength = Math.min(inputs.maxCombinationLength || 2, MAX_COMBINATION_LENGTH);
        let comboEstimate = 0;
        
        for (let length = 2; length <= maxLength; length++) {
            comboEstimate += Math.pow(baseWords, length);
        }
        
        estimatedSize += comboEstimate;
    }
    
    if (inputs.patternTemplates) {
        const templateCount = inputs.patternTemplates.split('\n').filter(t => t.trim()).length;
        estimatedSize += baseWords * templateCount * 100;
    }
    
    return Math.min(estimatedSize, MAX_SAFE_WORDS * 100);
}

/**
 * Show memory safety warning
 */
function showMemorySafetyWarning(tabType, estimatedSize) {
    const memoryWarning = document.getElementById(`${tabType}-memory-warning`);
    const warningText = document.getElementById(`${tabType}-warning-text`);
    
    if (!memoryWarning || !warningText) return;
    
    if (estimatedSize > MAX_SAFE_WORDS * 10) {
        memoryWarning.classList.add('show', 'error');
        warningText.textContent = `Warning: This could generate over ${(estimatedSize / 1000000).toFixed(1)}M words. This may cause performance issues.`;
    } else if (estimatedSize > MAX_SAFE_WORDS) {
        memoryWarning.classList.add('show');
        warningText.textContent = `This will generate approximately ${estimatedSize.toLocaleString()} words. Using streaming to prevent memory issues.`;
    } else {
        memoryWarning.classList.remove('show', 'error');
    }
}

/**
 * Enhanced throttled preview update for basic wordlist
 */
function updateBasicPreviewThrottled() {
    if (throttleTimeout) {
        clearTimeout(throttleTimeout);
    }
    
    throttleTimeout = setTimeout(() => {
        try {
            const inputs = readBasicInputs();
            const estimatedSize = estimateWordlistSize(inputs);
            showMemorySafetyWarning('basic', estimatedSize);
            
            startWordlistGeneration('basic', inputs);
        } catch (error) {
            console.error('Error in throttled basic preview update:', error);
        }
    }, 300);
}

/**
 * Enhanced throttled preview update for advanced wordlist
 */
function updateAdvancedPreviewThrottled() {
    if (advancedThrottleTimeout) {
        clearTimeout(advancedThrottleTimeout);
    }
    
    advancedThrottleTimeout = setTimeout(() => {
        try {
            const inputs = readAdvancedInputs();
            const estimatedSize = estimateWordlistSize(inputs);
            showMemorySafetyWarning('advanced', estimatedSize);
            
            startWordlistGeneration('advanced', inputs);
        } catch (error) {
            console.error('Error in throttled advanced preview update:', error);
        }
    }, 300);
}

/**
 * Streaming download for large wordlists
 */
async function downloadWordlistStreaming(mode, filename) {
    if (isDownloading) {
        alert('Download already in progress. Please wait for the current download to complete.');
        return;
    }
    
    isDownloading = true;
    
    const wordlist = mode === 'basic' ? generatedWordlist : advancedWordlist;
    
    if (wordlist.length === 0) {
        alert('No wordlist generated yet. Please generate a wordlist first.');
        isDownloading = false;
        return;
    }
    
    // Disable download buttons
    const downloadButtons = document.querySelectorAll('button[onclick*="download"]');
    downloadButtons.forEach(button => {
        button.disabled = true;
        button.textContent = 'Downloading...';
    });
    
    // Show download status
    const downloadStatus = document.querySelector('.download-status');
    const downloadText = document.querySelector('.download-status span');
    
    if (downloadStatus) {
        downloadStatus.classList.add('show');
        downloadText.textContent = 'Starting download...';
    }
    
    try {
        const chunkSize = DOWNLOAD_CHUNK_SIZE;
        let chunkNumber = 1;
        let totalDownloaded = 0;
        
        for (let i = 0; i < wordlist.length; i += chunkSize) {
            const chunk = wordlist.slice(i, i + chunkSize);
            const chunkContent = chunk.join('\n');
            const blob = new Blob([chunkContent], { type: 'text/plain' });
            const url = URL.createObjectURL(blob);
            
            const link = document.createElement('a');
            link.href = url;
            link.download = `${filename}_chunk_${chunkNumber}.txt`;
            link.style.display = 'none';
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            
            URL.revokeObjectURL(url);
            
            totalDownloaded += chunk.length;
            chunkNumber++;
            
            // Update download status
            if (downloadStatus) {
                downloadText.textContent = `Downloaded chunk ${chunkNumber - 1}, ${totalDownloaded.toLocaleString()} words total...`;
            }
        }
        
        // Final status update
        if (downloadStatus) {
            downloadText.textContent = `Download complete! ${totalDownloaded.toLocaleString()} words in ${chunkNumber - 1} files.`;
        }
        
        console.log(`Downloaded ${totalDownloaded} words in chunks to ${filename}`);
        
    } catch (error) {
        console.error('Error downloading wordlist:', error);
        alert('Error downloading wordlist. Please try again.');
        
        if (downloadStatus) {
            downloadText.textContent = 'Download failed. Please try again.';
        }
    } finally {
        // Re-enable download buttons
        downloadButtons.forEach(button => {
            button.disabled = false;
            button.textContent = button.textContent.replace('Downloading...', 'Download .txt File');
        });
        
        // Hide download status after delay
        setTimeout(() => {
            if (downloadStatus) {
                downloadStatus.classList.remove('show');
            }
        }, 3000);
        
        isDownloading = false;
    }
}

/**
 * Download basic wordlist
 */
async function downloadBasicWordlist() {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const filename = `wordlist_${timestamp}`;
    await downloadWordlistStreaming('basic', filename);
}

/**
 * Download advanced wordlist
 */
async function downloadAdvancedWordlist() {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const filename = `advanced_wordlist_${timestamp}`;
    await downloadWordlistStreaming('advanced', filename);
}

/**
 * Add event listeners
 */
function addBasicEventListeners() {
    const inputElements = [
        'base-words', 'additional-keywords', 'target-name',
        'capitalize-first', 'leetspeak', 'append-numbers', 'append-years', 'append-date',
        'prefix', 'suffix', 'numbers-only', 'min-digits', 'max-digits'
    ];
    
    inputElements.forEach(id => {
        const element = document.getElementById(id);
        if (element) {
            element.addEventListener('input', updateBasicPreviewThrottled);
            element.addEventListener('change', updateBasicPreviewThrottled);
        }
    });
}

function addAdvancedEventListeners() {
    const advancedInputs = [
        'advanced-base-words', 'advanced-keywords', 'advanced-target-name',
        'pattern-templates-input', 'regex-pattern', 'custom-leetspeak-input',
        'enable-shuffle', 'enable-combinations', 'enable-permutations',
        'max-combination-length', 'multiple-prefixes', 'multiple-suffixes',
        'advanced-capitalize', 'advanced-leetspeak', 'advanced-lowercase', 'advanced-uppercase'
    ];
    
    advancedInputs.forEach(id => {
        const element = document.getElementById(id);
        if (element) {
            element.addEventListener('input', updateAdvancedPreviewThrottled);
            element.addEventListener('change', updateAdvancedPreviewThrottled);
        }
    });
}

/**
 * Toggle collapsible sections
 */
function toggleCollapsible(sectionId) {
    const content = document.getElementById(sectionId);
    const header = content.previousElementSibling;
    const icon = header.querySelector('.collapsible-icon');
    
    if (content.classList.contains('active')) {
        content.classList.remove('active');
        header.classList.remove('active');
        icon.textContent = '▼';
    } else {
        content.classList.add('active');
        header.classList.add('active');
        icon.textContent = '▲';
    }
}

/**
 * Tab switching functionality
 */
function showTab(tabName, event) {
    const tabContents = document.querySelectorAll('.tab-content');
    tabContents.forEach(content => content.classList.remove('active'));
    
    const tabButtons = document.querySelectorAll('.tab-button');
    tabButtons.forEach(button => button.classList.remove('active'));
    
    document.getElementById(tabName).classList.add('active');
    
    if (event) {
        event.target.classList.add('active');
    }
}

/**
 * Update worker status
 */
function updateWorkerStatus(status, message) {
    const workerStatuses = document.querySelectorAll('.worker-status');
    const workerTexts = document.querySelectorAll('.worker-status span');
    
    workerStatuses.forEach(workerStatus => {
        workerStatus.classList.add('show');
        if (status === 'offline') {
            workerStatus.classList.add('offline');
        } else {
            workerStatus.classList.remove('offline');
        }
    });
    
    workerTexts.forEach(workerText => {
        workerText.textContent = message;
    });
}

/**
 * Stop generation button
 */
function stopGeneration() {
    stopWordlistGeneration();
}

/**
 * Initialize the enhanced wordlist generator
 */
function initializeEnhancedWordlistGenerator() {
    initializeWorker();
    addBasicEventListeners();
    addAdvancedEventListeners();
    updateBasicPreviewThrottled();
    updateAdvancedPreviewThrottled();
    console.log('Enhanced Wordlist Generator initialized with Web Worker support');
}

// Fallback async generators for main thread
async function* generateBasicWordlistAsync() {
    // Fallback implementation
    yield 'fallback';
}

async function* generateAdvancedWordlistAsync() {
    // Fallback implementation
    yield 'fallback';
}

// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', function() {
    initializeEnhancedWordlistGenerator();
});

// Cleanup on page unload
window.addEventListener('beforeunload', function() {
    if (throttleTimeout) clearTimeout(throttleTimeout);
    if (advancedThrottleTimeout) clearTimeout(advancedThrottleTimeout);
    if (worker) {
        worker.terminate();
    }
});
