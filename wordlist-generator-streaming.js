// ============================================================================
// STREAMING WORDLIST GENERATOR - MEMORY-SAFE IMPLEMENTATION
// ============================================================================

// Global variables for streaming wordlist generation
let generatedWordlist = [];
let advancedWordlist = [];
let isGenerating = false;
let isDownloading = false;
let throttleTimeout = null;
let advancedThrottleTimeout = null;
let currentGenerator = null;
let progressCallback = null;

// Memory safety limits
const MAX_SAFE_WORDS = 1000000; // 1 million words
const MAX_COMBINATION_LENGTH = 4; // Maximum safe combination length
const MAX_LEETSPEAK_DEPTH = 3; // Maximum leetspeak recursion depth
const CHUNK_SIZE = 1000; // Words per chunk for processing
const PREVIEW_CHUNK_SIZE = 100; // Words per preview update

// Leetspeak character mappings
const leetspeakMap = {
    'a': ['4', '@'],
    'e': ['3'],
    'i': ['1', '!'],
    'o': ['0'],
    's': ['5', '$'],
    't': ['7'],
    'l': ['1'],
    'g': ['9'],
    'b': ['6'],
    'z': ['2']
};

// ============================================================================
// UTILITY FUNCTIONS
// ============================================================================

/**
 * Calculate total combinations for numbers-only mode
 * @param {number} minDigits - Minimum digits
 * @param {number} maxDigits - Maximum digits
 * @returns {number} Total combinations
 */
function calculateNumbersOnlyTotal(minDigits, maxDigits) {
    let total = 0;
    for (let digits = minDigits; digits <= maxDigits; digits++) {
        total += Math.pow(10, digits);
    }
    return total;
}

/**
 * Check if wordlist size would be safe
 * @param {number} estimatedSize - Estimated wordlist size
 * @returns {Object} Safety check result
 */
function checkMemorySafety(estimatedSize) {
    if (estimatedSize > MAX_SAFE_WORDS * 10) {
        return {
            safe: false,
            warning: `Warning: This could generate over ${(estimatedSize / 1000000).toFixed(1)}M words. This may cause performance issues.`,
            recommended: 'Consider reducing input size or using more specific filters.'
        };
    } else if (estimatedSize > MAX_SAFE_WORDS) {
        return {
            safe: true,
            warning: `This will generate approximately ${estimatedSize.toLocaleString()} words.`,
            recommended: 'Generation will use streaming to prevent memory issues.'
        };
    }
    return { safe: true, warning: null, recommended: null };
}

/**
 * Shuffle array using Fisher-Yates algorithm (memory-safe for large arrays)
 * @param {Array} array - Array to shuffle
 * @returns {Array} Shuffled array
 */
function shuffleArray(array) {
    const shuffled = [...array];
    for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
}

// ============================================================================
// ASYNC GENERATOR FUNCTIONS
// ============================================================================

/**
 * Async generator for numbers-only wordlist
 * @param {number} minDigits - Minimum digits
 * @param {number} maxDigits - Maximum digits
 * @param {Function} onProgress - Progress callback
 */
async function* generateNumbersOnlyAsync(minDigits, maxDigits, onProgress = null) {
    const totalCombinations = calculateNumbersOnlyTotal(minDigits, maxDigits);
    let processed = 0;
    
    for (let digits = minDigits; digits <= maxDigits; digits++) {
        const maxNumber = Math.pow(10, digits) - 1;
        for (let i = 0; i <= maxNumber; i++) {
            yield i.toString().padStart(digits, '0');
            processed++;
            
            if (onProgress && processed % 10000 === 0) {
                onProgress(processed, totalCombinations);
            }
        }
    }
    
    if (onProgress) {
        onProgress(totalCombinations, totalCombinations);
    }
}

/**
 * Async generator for number suffixes (0-99)
 */
async function* generateNumberSuffixesAsync() {
    for (let i = 0; i <= 99; i++) {
        yield i.toString().padStart(2, '0');
    }
}

/**
 * Async generator for year suffixes (1900-2100)
 */
async function* generateYearSuffixesAsync() {
    for (let year = 1900; year <= 2100; year++) {
        yield year.toString();
    }
}

/**
 * Async generator for date suffixes
 */
async function* generateDateSuffixesAsync() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    
    yield year.toString(); // YYYY
    yield year + month; // YYYYMM
    yield year + month + day; // YYYYMMDD
}

/**
 * Apply capitalization transformation
 * @param {string} word - Input word
 * @returns {string} Capitalized word
 */
function applyCapitalization(word) {
    return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
}

/**
 * Apply leetspeak transformation with depth limit
 * @param {string} word - Input word
 * @param {Object} customMappings - Custom leetspeak mappings
 * @param {number} maxDepth - Maximum recursion depth
 */
async function* applyLeetspeakAsync(word, customMappings = {}, maxDepth = MAX_LEETSPEAK_DEPTH) {
    const mappings = Object.keys(customMappings).length > 0 ? customMappings : leetspeakMap;
    const variations = new Set([word]);
    const queue = [{ word, depth: 0 }];
    
    while (queue.length > 0) {
        const { word: currentWord, depth } = queue.shift();
        
        if (depth >= maxDepth) continue;
        
        for (const [char, replacements] of Object.entries(mappings)) {
            if (currentWord.toLowerCase().includes(char)) {
                for (const replacement of replacements) {
                    const newWord = currentWord.replace(new RegExp(char, 'gi'), replacement);
                    if (!variations.has(newWord)) {
                        variations.add(newWord);
                        queue.push({ word: newWord, depth: depth + 1 });
                        yield newWord;
                    }
                }
            }
        }
    }
}

/**
 * Parse custom leetspeak mappings
 * @param {string} leetspeakInput - Raw leetspeak input
 * @returns {Object} Parsed mappings
 */
function parseCustomLeetspeak(leetspeakInput) {
    const mappings = {};
    if (!leetspeakInput.trim()) return mappings;
    
    const lines = leetspeakInput.split('\n').map(line => line.trim()).filter(line => line);
    
    for (const line of lines) {
        if (line.includes('->')) {
            const [original, replacement] = line.split('->').map(s => s.trim());
            if (original && replacement) {
                mappings[original.toLowerCase()] = replacement;
            }
        }
    }
    
    return mappings;
}

/**
 * Async generator for word combinations (memory-safe)
 * @param {Array} words - Base words
 * @param {number} maxLength - Maximum combination length
 */
async function* generateWordCombinationsAsync(words, maxLength) {
    const safeMaxLength = Math.min(maxLength, MAX_COMBINATION_LENGTH);
    
    function* generateCombos(current, remaining, length) {
        if (length === 0) {
            yield current.join('');
            return;
        }
        
        for (let i = 0; i < remaining.length; i++) {
            yield* generateCombos([...current, remaining[i]], remaining.slice(i + 1), length - 1);
        }
    }
    
    for (let length = 2; length <= safeMaxLength; length++) {
        yield* generateCombos([], words, length);
    }
}

/**
 * Async generator for word permutations (memory-safe)
 * @param {Array} words - Base words
 * @param {number} maxLength - Maximum permutation length
 */
async function* generateWordPermutationsAsync(words, maxLength) {
    const safeMaxLength = Math.min(maxLength, MAX_COMBINATION_LENGTH);
    
    function* generatePerms(current, remaining, length) {
        if (length === 0) {
            yield current.join('');
            return;
        }
        
        for (let i = 0; i < remaining.length; i++) {
            const newRemaining = [...remaining];
            const item = newRemaining.splice(i, 1)[0];
            yield* generatePerms([...current, item], newRemaining, length - 1);
        }
    }
    
    for (let length = 2; length <= safeMaxLength; length++) {
        yield* generatePerms([], words, length);
    }
}

/**
 * Apply pattern templates with streaming
 * @param {Array} words - Base words
 * @param {string} templatesInput - Pattern templates
 * @param {Array} prefixes - Prefixes
 * @param {Array} suffixes - Suffixes
 */
async function* applyPatternTemplatesAsync(words, templatesInput, prefixes, suffixes) {
    if (!templatesInput.trim()) return;
    
    const templates = templatesInput.split('\n').map(t => t.trim()).filter(t => t);
    
    for (const template of templates) {
        for (const word of words) {
            let processedTemplate = template
                .replace(/{word}/g, word)
                .replace(/{prefix}/g, prefixes.length > 0 ? prefixes.join('|') : '')
                .replace(/{suffix}/g, suffixes.length > 0 ? suffixes.join('|') : '');
            
            if (processedTemplate.includes('{number}')) {
                for await (const number of generateNumberSuffixesAsync()) {
                    yield processedTemplate.replace(/{number}/g, number);
                }
            } else if (processedTemplate.includes('{year}')) {
                for await (const year of generateYearSuffixesAsync()) {
                    yield processedTemplate.replace(/{year}/g, year);
                }
            } else {
                yield processedTemplate;
            }
        }
    }
}

/**
 * Apply regex filtering incrementally
 * @param {AsyncGenerator} wordGenerator - Source word generator
 * @param {string} regexPattern - Regex pattern
 */
async function* applyRegexFilteringAsync(wordGenerator, regexPattern) {
    if (!regexPattern.trim()) {
        yield* wordGenerator;
        return;
    }
    
    try {
        const regex = new RegExp(regexPattern);
        for await (const word of wordGenerator) {
            if (regex.test(word)) {
                yield word;
            }
        }
    } catch (error) {
        console.error('Invalid regex pattern:', error);
        // Yield all words if regex is invalid
        yield* wordGenerator;
    }
}

// ============================================================================
// MAIN GENERATION FUNCTIONS
// ============================================================================

/**
 * Read basic wordlist inputs
 * @returns {Object} Input values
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
 * Read advanced wordlist inputs
 * @returns {Object} Input values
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
 * Basic wordlist generator with streaming
 */
async function* generateBasicWordlistAsync() {
    const inputs = readBasicInputs();
    
    // Handle numbers-only mode
    if (inputs.numbersOnly) {
        yield* generateNumbersOnlyAsync(inputs.minDigits, inputs.maxDigits);
        return;
    }
    
    // Collect base words
    const baseWords = [];
    
    if (inputs.baseWords) {
        const words = inputs.baseWords.split('\n')
            .map(word => word.trim())
            .filter(word => word.length > 0);
        baseWords.push(...words);
    }
    
    if (inputs.additionalKeywords) {
        const keywords = inputs.additionalKeywords.split(',')
            .map(keyword => keyword.trim())
            .filter(keyword => keyword.length > 0);
        baseWords.push(...keywords);
    }
    
    if (inputs.targetName) {
        baseWords.push(inputs.targetName);
    }
    
    if (baseWords.length === 0) return;
    
    const uniqueBaseWords = [...new Set(baseWords)];
    let words = [...uniqueBaseWords];
    
    // Apply transformations
    if (inputs.capitalizeFirst) {
        words = words.map(word => applyCapitalization(word));
    }
    
    if (inputs.leetspeak) {
        const leetspeakWords = [];
        for (const word of words) {
            for await (const leetWord of applyLeetspeakAsync(word)) {
                leetspeakWords.push(leetWord);
            }
        }
        words = [...new Set([...words, ...leetspeakWords])];
    }
    
    // Apply prefix and suffix
    if (inputs.prefix || inputs.suffix) {
        const prefixedSuffixedWords = [];
        for (const word of words) {
            if (inputs.prefix) {
                prefixedSuffixedWords.push(inputs.prefix + word);
            }
            if (inputs.suffix) {
                prefixedSuffixedWords.push(word + inputs.suffix);
            }
            if (inputs.prefix && inputs.suffix) {
                prefixedSuffixedWords.push(inputs.prefix + word + inputs.suffix);
            }
        }
        words = [...new Set([...words, ...prefixedSuffixedWords])];
    }
    
    // Yield base words
    for (const word of words) {
        yield word;
    }
    
    // Append numbers
    if (inputs.appendNumbers) {
        for (const word of words) {
            for await (const number of generateNumberSuffixesAsync()) {
                yield word + number;
            }
        }
    }
    
    // Append years
    if (inputs.appendYears) {
        for (const word of words) {
            for await (const year of generateYearSuffixesAsync()) {
                yield word + year;
            }
        }
    }
    
    // Append dates
    if (inputs.appendDate) {
        for (const word of words) {
            for await (const date of generateDateSuffixesAsync()) {
                yield word + date;
            }
        }
    }
}

/**
 * Advanced wordlist generator with streaming
 */
async function* generateAdvancedWordlistAsync() {
    const inputs = readAdvancedInputs();
    
    // Collect base words
    const baseWords = [];
    
    if (inputs.baseWords) {
        const words = inputs.baseWords.split('\n')
            .map(word => word.trim())
            .filter(word => word.length > 0);
        baseWords.push(...words);
    }
    
    if (inputs.keywords) {
        const keywords = inputs.keywords.split(',')
            .map(keyword => keyword.trim())
            .filter(keyword => keyword.length > 0);
        baseWords.push(...keywords);
    }
    
    if (inputs.targetName) {
        baseWords.push(inputs.targetName);
    }
    
    if (baseWords.length === 0) return;
    
    const uniqueBaseWords = [...new Set(baseWords)];
    let words = [...uniqueBaseWords];
    
    // Apply transformations
    if (inputs.capitalize) {
        words = words.map(word => applyCapitalization(word));
    }
    
    if (inputs.leetspeak) {
        const customMappings = parseCustomLeetspeak(inputs.customLeetspeak);
        const leetspeakWords = [];
        for (const word of words) {
            for await (const leetWord of applyLeetspeakAsync(word, customMappings)) {
                leetspeakWords.push(leetWord);
            }
        }
        words = [...new Set([...words, ...leetspeakWords])];
    }
    
    if (inputs.lowercase) {
        words = words.map(word => word.toLowerCase());
    }
    
    if (inputs.uppercase) {
        words = words.map(word => word.toUpperCase());
    }
    
    // Apply multiple prefixes and suffixes
    const prefixes = inputs.multiplePrefixes ? 
        inputs.multiplePrefixes.split('\n').map(p => p.trim()).filter(p => p) : [];
    const suffixes = inputs.multipleSuffixes ? 
        inputs.multipleSuffixes.split('\n').map(s => s.trim()).filter(s => s) : [];
    
    if (prefixes.length > 0 || suffixes.length > 0) {
        const prefixedSuffixedWords = [];
        for (const word of words) {
            if (prefixes.length > 0) {
                for (const prefix of prefixes) {
                    prefixedSuffixedWords.push(prefix + word);
                }
            }
            if (suffixes.length > 0) {
                for (const suffix of suffixes) {
                    prefixedSuffixedWords.push(word + suffix);
                }
            }
            if (prefixes.length > 0 && suffixes.length > 0) {
                for (const prefix of prefixes) {
                    for (const suffix of suffixes) {
                        prefixedSuffixedWords.push(prefix + word + suffix);
                    }
                }
            }
        }
        words = [...new Set([...words, ...prefixedSuffixedWords])];
    }
    
    // Yield base words
    for (const word of words) {
        yield word;
    }
    
    // Apply pattern templates
    if (inputs.patternTemplates) {
        for await (const templateWord of applyPatternTemplatesAsync(words, inputs.patternTemplates, prefixes, suffixes)) {
            yield templateWord;
        }
    }
    
    // Generate combinations
    if (inputs.enableCombinations) {
        for await (const combo of generateWordCombinationsAsync(words, inputs.maxCombinationLength)) {
            yield combo;
        }
    }
    
    // Generate permutations
    if (inputs.enablePermutations) {
        for await (const perm of generateWordPermutationsAsync(words, inputs.maxCombinationLength)) {
            yield perm;
        }
    }
}

// ============================================================================
// PREVIEW AND UI FUNCTIONS
// ============================================================================

/**
 * Update preview with streaming data
 * @param {string} previewId - Preview element ID
 * @param {AsyncGenerator} wordGenerator - Word generator
 * @param {Function} onComplete - Completion callback
 */
async function updatePreviewStreaming(previewId, wordGenerator, onComplete = null) {
    const previewArea = document.getElementById(previewId);
    const maxPreviewWords = 100;
    const words = [];
    let totalWords = 0;
    
    // Get corresponding progress elements
    const isAdvanced = previewId.includes('advanced');
    const progressBar = document.getElementById(isAdvanced ? 'advanced-progress' : 'basic-progress');
    const progressText = document.getElementById(isAdvanced ? 'advanced-progress-text' : 'basic-progress-text');
    const memoryWarning = document.getElementById(isAdvanced ? 'advanced-memory-warning' : 'basic-memory-warning');
    const warningText = document.getElementById(isAdvanced ? 'advanced-warning-text' : 'basic-warning-text');
    
    // Show progress bar
    progressBar.style.display = 'block';
    
    try {
        for await (const word of wordGenerator) {
            if (words.length < maxPreviewWords) {
                words.push(word);
            }
            totalWords++;
            
            // Update progress
            if (totalWords % 1000 === 0) {
                const progress = Math.min(100, (totalWords / 10000) * 100);
                progressBar.querySelector('.progress-fill').style.width = `${progress}%`;
                progressText.textContent = `Generated ${totalWords.toLocaleString()} words...`;
                
                // Check memory safety
                if (totalWords > MAX_SAFE_WORDS) {
                    memoryWarning.classList.add('show', 'error');
                    warningText.textContent = `Large wordlist detected (${totalWords.toLocaleString()} words). Using streaming to prevent memory issues.`;
                } else if (totalWords > MAX_SAFE_WORDS / 2) {
                    memoryWarning.classList.add('show');
                    warningText.textContent = `Generating ${totalWords.toLocaleString()} words. Using streaming for optimal performance.`;
                }
            }
            
            // Update preview every chunk
            if (words.length === maxPreviewWords || totalWords % PREVIEW_CHUNK_SIZE === 0) {
                let previewText = `Generated ${totalWords.toLocaleString()} words total.\n\n`;
                previewText += `Preview (first ${Math.min(maxPreviewWords, totalWords)} words):\n\n`;
                previewText += words.join('\n');
                
                if (totalWords > maxPreviewWords) {
                    previewText += `\n\n... and ${(totalWords - maxPreviewWords).toLocaleString()} more words`;
                }
                
                previewArea.textContent = previewText;
            }
        }
        
        // Final update
        let previewText = `Generated ${totalWords.toLocaleString()} words total.\n\n`;
        previewText += `Preview (first ${Math.min(maxPreviewWords, totalWords)} words):\n\n`;
        previewText += words.join('\n');
        
        if (totalWords > maxPreviewWords) {
            previewText += `\n\n... and ${(totalWords - maxPreviewWords).toLocaleString()} more words`;
        }
        
        previewArea.textContent = previewText;
        
        // Hide progress bar
        progressBar.style.display = 'none';
        progressText.textContent = '';
        
        if (onComplete) {
            onComplete(totalWords);
        }
        
    } catch (error) {
        console.error('Error updating preview:', error);
        previewArea.textContent = 'Error generating preview. Please check your inputs.';
        progressBar.style.display = 'none';
        progressText.textContent = '';
    }
}

/**
 * Throttled preview update for basic wordlist
 */
function updateBasicPreviewThrottled() {
    if (throttleTimeout) {
        clearTimeout(throttleTimeout);
    }
    
    throttleTimeout = setTimeout(async () => {
        try {
            const wordGenerator = generateBasicWordlistAsync();
            await updatePreviewStreaming('preview-area', wordGenerator, (totalWords) => {
                generatedWordlist = Array.from({ length: totalWords }, (_, i) => i); // Placeholder
            });
        } catch (error) {
            console.error('Error in throttled basic preview update:', error);
        }
    }, 300);
}

/**
 * Throttled preview update for advanced wordlist
 */
function updateAdvancedPreviewThrottled() {
    if (advancedThrottleTimeout) {
        clearTimeout(advancedThrottleTimeout);
    }
    
    advancedThrottleTimeout = setTimeout(async () => {
        try {
            const wordGenerator = generateAdvancedWordlistAsync();
            await updatePreviewStreaming('advanced-preview', wordGenerator, (totalWords) => {
                advancedWordlist = Array.from({ length: totalWords }, (_, i) => i); // Placeholder
            });
        } catch (error) {
            console.error('Error in throttled advanced preview update:', error);
        }
    }, 300);
}

// ============================================================================
// STREAMING DOWNLOAD FUNCTIONS
// ============================================================================

/**
 * Streaming download for large wordlists
 * @param {AsyncGenerator} wordGenerator - Word generator
 * @param {string} filename - Download filename
 * @param {Function} onProgress - Progress callback
 */
async function downloadWordlistStreaming(wordGenerator, filename, onProgress = null) {
    if (isDownloading) {
        alert('Download already in progress. Please wait for the current download to complete.');
        return;
    }
    
    isDownloading = true;
    
    // Get download status elements
    const downloadStatus = document.querySelector('.download-status');
    const downloadText = document.querySelector('.download-status span');
    
    // Disable download button
    const downloadButtons = document.querySelectorAll('button[onclick*="download"]');
    downloadButtons.forEach(button => {
        button.disabled = true;
        button.textContent = 'Downloading...';
    });
    
    // Show download status
    if (downloadStatus) {
        downloadStatus.classList.add('show');
        downloadText.textContent = 'Starting download...';
    }
    
    try {
        const chunks = [];
        let wordCount = 0;
        const chunkSize = 10000; // 10k words per chunk
        let chunkNumber = 1;
        
        for await (const word of wordGenerator) {
            chunks.push(word);
            wordCount++;
            
            if (chunks.length >= chunkSize) {
                // Create and download chunk
                const chunkContent = chunks.join('\n') + '\n';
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
                chunks.length = 0; // Clear chunk
                chunkNumber++;
                
                // Update download status
                if (downloadStatus) {
                    downloadText.textContent = `Downloaded chunk ${chunkNumber - 1}, ${wordCount.toLocaleString()} words total...`;
                }
                
                if (onProgress) {
                    onProgress(wordCount);
                }
            }
        }
        
        // Download remaining words
        if (chunks.length > 0) {
            const chunkContent = chunks.join('\n');
            const blob = new Blob([chunkContent], { type: 'text/plain' });
            const url = URL.createObjectURL(blob);
            
            const link = document.createElement('a');
            link.href = url;
            link.download = `${filename}_final.txt`;
            link.style.display = 'none';
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            
            URL.revokeObjectURL(url);
        }
        
        // Final status update
        if (downloadStatus) {
            downloadText.textContent = `Download complete! ${wordCount.toLocaleString()} words in ${chunkNumber} files.`;
        }
        
        console.log(`Downloaded ${wordCount} words in chunks to ${filename}`);
        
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
    
    const wordGenerator = generateBasicWordlistAsync();
    await downloadWordlistStreaming(wordGenerator, filename);
}

/**
 * Download advanced wordlist
 */
async function downloadAdvancedWordlist() {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const filename = `advanced_wordlist_${timestamp}`;
    
    const wordGenerator = generateAdvancedWordlistAsync();
    await downloadWordlistStreaming(wordGenerator, filename);
}

// ============================================================================
// EVENT LISTENERS AND INITIALIZATION
// ============================================================================

/**
 * Add event listeners for basic wordlist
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

/**
 * Add event listeners for advanced wordlist
 */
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
 * @param {string} sectionId - Section ID to toggle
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
 * @param {string} tabName - Tab name to show
 * @param {Event} event - Click event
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
 * Estimate wordlist size for memory safety warnings
 * @param {Object} inputs - Input parameters
 * @returns {number} Estimated wordlist size
 */
function estimateWordlistSize(inputs) {
    let baseWords = 0;
    
    // Count base words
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
    
    // Apply transformations
    if (inputs.leetspeak) {
        estimatedSize *= 3; // Rough estimate for leetspeak variations
    }
    
    if (inputs.capitalize) {
        estimatedSize *= 2;
    }
    
    // Prefix/suffix combinations
    const prefixCount = inputs.multiplePrefixes ? 
        inputs.multiplePrefixes.split('\n').filter(p => p.trim()).length : 0;
    const suffixCount = inputs.multipleSuffixes ? 
        inputs.multipleSuffixes.split('\n').filter(s => s.trim()).length : 0;
    
    if (prefixCount > 0 || suffixCount > 0) {
        estimatedSize *= (1 + prefixCount + suffixCount + (prefixCount * suffixCount));
    }
    
    // Combinations and permutations
    if (inputs.enableCombinations || inputs.enablePermutations) {
        const maxLength = Math.min(inputs.maxCombinationLength || 2, MAX_COMBINATION_LENGTH);
        let comboEstimate = 0;
        
        for (let length = 2; length <= maxLength; length++) {
            comboEstimate += Math.pow(baseWords, length);
        }
        
        estimatedSize += comboEstimate;
    }
    
    // Pattern templates
    if (inputs.patternTemplates) {
        const templateCount = inputs.patternTemplates.split('\n').filter(t => t.trim()).length;
        estimatedSize += baseWords * templateCount * 100; // Rough estimate for number/year placeholders
    }
    
    return Math.min(estimatedSize, MAX_SAFE_WORDS * 100); // Cap at reasonable maximum
}

/**
 * Show memory safety warning
 * @param {string} tabType - 'basic' or 'advanced'
 * @param {number} estimatedSize - Estimated wordlist size
 */
function showMemorySafetyWarning(tabType, estimatedSize) {
    const memoryWarning = document.getElementById(`${tabType}-memory-warning`);
    const warningText = document.getElementById(`${tabType}-warning-text`);
    
    if (!memoryWarning || !warningText) return;
    
    const safety = checkMemorySafety(estimatedSize);
    
    if (safety.warning) {
        memoryWarning.classList.add('show');
        if (!safety.safe) {
            memoryWarning.classList.add('error');
        }
        warningText.textContent = safety.warning;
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
    
    throttleTimeout = setTimeout(async () => {
        try {
            const inputs = readBasicInputs();
            const estimatedSize = estimateWordlistSize(inputs);
            showMemorySafetyWarning('basic', estimatedSize);
            
            const wordGenerator = generateBasicWordlistAsync();
            await updatePreviewStreaming('preview-area', wordGenerator, (totalWords) => {
                generatedWordlist = Array.from({ length: totalWords }, (_, i) => i); // Placeholder
            });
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
    
    advancedThrottleTimeout = setTimeout(async () => {
        try {
            const inputs = readAdvancedInputs();
            const estimatedSize = estimateWordlistSize(inputs);
            showMemorySafetyWarning('advanced', estimatedSize);
            
            const wordGenerator = generateAdvancedWordlistAsync();
            await updatePreviewStreaming('advanced-preview', wordGenerator, (totalWords) => {
                advancedWordlist = Array.from({ length: totalWords }, (_, i) => i); // Placeholder
            });
        } catch (error) {
            console.error('Error in throttled advanced preview update:', error);
        }
    }, 300);
}

/**
 * Initialize the streaming wordlist generator
 */
function initializeStreamingWordlistGenerator() {
    addBasicEventListeners();
    addAdvancedEventListeners();
    updateBasicPreviewThrottled();
    updateAdvancedPreviewThrottled();
    console.log('Streaming Wordlist Generator initialized with memory safety features');
}

// ============================================================================
// INITIALIZATION
// ============================================================================

// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', function() {
    initializeStreamingWordlistGenerator();
});

// Cleanup on page unload
window.addEventListener('beforeunload', function() {
    if (throttleTimeout) clearTimeout(throttleTimeout);
    if (advancedThrottleTimeout) clearTimeout(advancedThrottleTimeout);
});
