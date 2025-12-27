// ============================================================================
// WORDLIST GENERATOR - IMPROVED JAVASCRIPT IMPLEMENTATION
// ============================================================================

// Global variables for wordlist generation
let generatedWordlist = [];
let isGenerating = false;
let isDownloading = false;
let throttleTimeout = null;
let chunkedGenerationTimeout = null;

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
// INPUT READING FUNCTIONS
// ============================================================================

/**
 * Read all user inputs from the form
 * @returns {Object} Object containing all form values
 */
function readUserInputs() {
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
 * Validate user inputs for range checks and other constraints
 * @param {Object} inputs - User input object
 * @returns {boolean} True if inputs are valid, false otherwise
 */
function validateInputs(inputs) {
    // Check if minDigits > maxDigits for numbers-only mode
    if (inputs.numbersOnly && inputs.minDigits > inputs.maxDigits) {
        alert('Min digits cannot be greater than Max digits');
        return false;
    }
    
    // Check for reasonable limits to prevent browser crashes
    if (inputs.numbersOnly) {
        const totalCombinations = calculateNumbersOnlyTotal(inputs.minDigits, inputs.maxDigits);
        if (totalCombinations > 10000000) { // 10 million limit
            alert('Warning: This will generate over 10 million numbers. This may cause performance issues.');
        }
    }
    
    return true;
}

/**
 * Calculate total number of combinations for numbers-only mode
 * @param {number} minDigits - Minimum digits
 * @param {number} maxDigits - Maximum digits
 * @returns {number} Total number of combinations
 */
function calculateNumbersOnlyTotal(minDigits, maxDigits) {
    let total = 0;
    for (let digits = minDigits; digits <= maxDigits; digits++) {
        total += Math.pow(10, digits);
    }
    return total;
}

// ============================================================================
// DATE GENERATION FUNCTIONS
// ============================================================================

/**
 * Generate current date suffixes
 * @returns {Array} Array of date strings in different formats
 */
function generateDateSuffixes() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    
    return [
        year.toString(),                    // YYYY
        year + month,                       // YYYYMM
        year + month + day                  // YYYYMMDD
    ];
}

// ============================================================================
// WORD GENERATION FUNCTIONS
// ============================================================================

/**
 * Generate numbers-only wordlist with chunked processing for large datasets
 * @param {number} minDigits - Minimum number of digits
 * @param {number} maxDigits - Maximum number of digits
 * @param {Function} onProgress - Callback function for progress updates
 * @returns {Promise<Array>} Promise that resolves to array of number strings
 */
function generateNumbersOnlyChunked(minDigits, maxDigits, onProgress = null) {
    return new Promise((resolve) => {
        // Check if generation is still needed (cancellation check)
        if (!isGenerating) {
            resolve([]);
            return;
        }
        
        const numbers = [];
        const totalCombinations = calculateNumbersOnlyTotal(minDigits, maxDigits);
        const chunkSize = 100000; // Process 100k numbers at a time
        let processed = 0;
        
        function processChunk() {
            // Cancellation check at start of each chunk
            if (!isGenerating) {
                resolve([]);
                return;
            }
            
            const startTime = performance.now();
            let chunkProcessed = 0;
            
            while (chunkProcessed < chunkSize && processed < totalCombinations) {
                // Calculate current number to process
                let currentDigits = minDigits;
                let currentNumber = processed;
                
                // Find which digit range we're in
                for (let digits = minDigits; digits <= maxDigits; digits++) {
                    const rangeSize = Math.pow(10, digits);
                    if (currentNumber < rangeSize) {
                        currentDigits = digits;
                        break;
                    }
                    currentNumber -= rangeSize;
                }
                
                // Generate the number with proper padding
                numbers.push(currentNumber.toString().padStart(currentDigits, '0'));
                
                processed++;
                chunkProcessed++;
                
                // Check if we've exceeded time budget (5ms)
                if (performance.now() - startTime > 5) {
                    break;
                }
            }
            
            // Update progress if callback provided
            if (onProgress) {
                onProgress(processed, totalCombinations);
            }
            
            // Continue processing if not done and still generating
            if (processed < totalCombinations && isGenerating) {
                chunkedGenerationTimeout = setTimeout(processChunk, 0);
            } else {
                resolve(numbers);
            }
        }
        
        // Start processing
        processChunk();
    });
}

/**
 * Generate numbers-only wordlist (always returns a Promise for consistency)
 * @param {number} minDigits - Minimum number of digits
 * @param {number} maxDigits - Maximum number of digits
 * @returns {Promise<Array>} Promise that resolves to array of number strings with leading zeros
 */
function generateNumbersOnly(minDigits, maxDigits) {
    const totalCombinations = calculateNumbersOnlyTotal(minDigits, maxDigits);
    
    if (totalCombinations > 1000000) {
        // Large dataset: use chunked async processing
        return generateNumbersOnlyChunked(minDigits, maxDigits);
    }
    
    // Small dataset: still return a Promise for consistency
    return Promise.resolve(
        Array.from({ length: totalCombinations }, (_, idx) => {
            let currentDigits = minDigits;
            let currentNumber = idx;
            for (let digits = minDigits; digits <= maxDigits; digits++) {
                const rangeSize = Math.pow(10, digits);
                if (currentNumber < rangeSize) {
                    currentDigits = digits;
                    break;
                }
                currentNumber -= rangeSize;
            }
            return currentNumber.toString().padStart(currentDigits, '0');
        })
    );
}

/**
 * Apply leetspeak transformation to a word
 * @param {string} word - Input word
 * @returns {Array} Array of leetspeak variations
 */
function applyLeetspeak(word) {
    const variations = [word];
    const lowerWord = word.toLowerCase();
    
    for (const [char, replacements] of Object.entries(leetspeakMap)) {
        if (lowerWord.includes(char)) {
            const newVariations = [];
            for (const variation of variations) {
                for (const replacement of replacements) {
                    newVariations.push(variation.replace(new RegExp(char, 'gi'), replacement));
                }
            }
            variations.push(...newVariations);
        }
    }
    
    return [...new Set(variations)]; // Remove duplicates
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
 * Generate number suffixes (0-99) with consistent 2-digit formatting
 * @returns {Array} Array of number strings
 */
function generateNumberSuffixes() {
    const numbers = [];
    for (let i = 0; i <= 99; i++) {
        numbers.push(i.toString().padStart(2, '0')); // 00, 01, ..., 99
    }
    return numbers;
}

/**
 * Generate year suffixes (1900-2100)
 * @returns {Array} Array of year strings
 */
function generateYearSuffixes() {
    const years = [];
    for (let year = 1900; year <= 2100; year++) {
        years.push(year.toString());
    }
    return years;
}

/**
 * Generate all possible combinations of base words with transformations
 * @param {Array} baseWords - Array of base words
 * @param {Object} options - Generation options
 * @returns {Array} Array of generated words
 */
function generateWordCombinations(baseWords, options) {
    let words = [...baseWords];
    
    // Apply leetspeak transformation
    if (options.leetspeak) {
        const leetspeakWords = [];
        for (const word of words) {
            leetspeakWords.push(...applyLeetspeak(word));
        }
        words = [...new Set([...words, ...leetspeakWords])];
    }
    
    // Apply capitalization
    if (options.capitalizeFirst) {
        const capitalizedWords = words.map(word => applyCapitalization(word));
        words = [...new Set([...words, ...capitalizedWords])];
    }
    
    // Add prefix and suffix
    if (options.prefix || options.suffix) {
        const prefixedSuffixedWords = [];
        for (const word of words) {
            if (options.prefix) {
                prefixedSuffixedWords.push(options.prefix + word);
            }
            if (options.suffix) {
                prefixedSuffixedWords.push(word + options.suffix);
            }
            if (options.prefix && options.suffix) {
                prefixedSuffixedWords.push(options.prefix + word + options.suffix);
            }
        }
        words = [...new Set([...words, ...prefixedSuffixedWords])];
    }
    
    // Append numbers (0-99) with safety limit for huge wordlists
    if (options.appendNumbers) {
        const MAX_SAFE_WORDS = 500000; // Arbitrary safe limit
        if (words.length < MAX_SAFE_WORDS) {
            const numberSuffixes = generateNumberSuffixes();
            const numberedWords = [];
            for (const word of words) {
                for (const number of numberSuffixes) {
                    numberedWords.push(word + number);
                }
            }
            words = [...new Set([...words, ...numberedWords])];
        } else {
            console.warn('Skipping number append for very large wordlist to prevent performance issues.');
        }
    }
    
    // Append years (1900-2100) with safety limit for huge wordlists
    if (options.appendYears) {
        const MAX_SAFE_WORDS = 500000; // Arbitrary safe limit
        if (words.length < MAX_SAFE_WORDS) {
            const yearSuffixes = generateYearSuffixes();
            const yearWords = [];
            for (const word of words) {
                for (const year of yearSuffixes) {
                    yearWords.push(word + year);
                }
            }
            words = [...new Set([...words, ...yearWords])];
        } else {
            console.warn('Skipping year append for very large wordlist to prevent performance issues.');
        }
    }
    
    // Append current date (YYYY, YYYYMM, YYYYMMDD) with safety limit for huge wordlists
    if (options.appendDate) {
        const dateSuffixes = generateDateSuffixes();
        const dateWords = [];
        const MAX_SAFE_WORDS = 500000; // Arbitrary safe limit
        if (words.length < MAX_SAFE_WORDS) {
            for (const word of words) {
                for (const date of dateSuffixes) {
                    dateWords.push(word + date);
                }
            }
            words = [...new Set([...words, ...dateWords])];
        } else {
            console.warn('Skipping date append for very large wordlist to prevent performance issues.');
        }
    }
    
    return words;
}

// ============================================================================
// MAIN WORDLIST GENERATION FUNCTION
// ============================================================================

/**
 * Generate the complete wordlist based on user inputs
 * @returns {Promise<Array>} Promise that resolves to array of generated words
 */
async function generateWordlist() {
    if (isGenerating) return generatedWordlist;
    
    isGenerating = true;
    const inputs = readUserInputs();
    let wordlist = [];
    
    try {
        // Validate inputs first
        if (!validateInputs(inputs)) {
            isGenerating = false;
            return generatedWordlist;
        }
        
        // Handle numbers-only wordlist
        if (inputs.numbersOnly) {
            wordlist = await generateNumbersOnly(inputs.minDigits, inputs.maxDigits);
        } else {
            // Collect base words from all sources
            const baseWords = [];
            
            // Add base words from textarea
            if (inputs.baseWords) {
                const words = inputs.baseWords.split('\n')
                    .map(word => word.trim())
                    .filter(word => word.length > 0);
                baseWords.push(...words);
            }
            
            // Add additional keywords
            if (inputs.additionalKeywords) {
                const keywords = inputs.additionalKeywords.split(',')
                    .map(keyword => keyword.trim())
                    .filter(keyword => keyword.length > 0);
                baseWords.push(...keywords);
            }
            
            // Add target name
            if (inputs.targetName) {
                baseWords.push(inputs.targetName);
            }
            
            // Remove duplicates from base words
            const uniqueBaseWords = [...new Set(baseWords)];
            
            if (uniqueBaseWords.length > 0) {
                // Generate combinations with transformations
                wordlist = generateWordCombinations(uniqueBaseWords, {
                    capitalizeFirst: inputs.capitalizeFirst,
                    leetspeak: inputs.leetspeak,
                    appendNumbers: inputs.appendNumbers,
                    appendYears: inputs.appendYears,
                    appendDate: inputs.appendDate,
                    prefix: inputs.prefix,
                    suffix: inputs.suffix
                });
            }
        }
        
        // Remove final duplicates and sort
        generatedWordlist = [...new Set(wordlist)].sort();
        
    } catch (error) {
        console.error('Error generating wordlist:', error);
        generatedWordlist = [];
    } finally {
        isGenerating = false;
    }
    
    return generatedWordlist;
}

// ============================================================================
// THROTTLED PREVIEW AND DISPLAY FUNCTIONS
// ============================================================================

/**
 * Update the preview area with generated words
 * @param {Array} wordlist - Array of generated words
 */
function updatePreview(wordlist) {
    const previewArea = document.getElementById('preview-area');
    const maxPreviewWords = 100;
    
    if (wordlist.length === 0) {
        previewArea.textContent = 'No words generated. Please add some base words or enable numbers-only mode.';
        return;
    }
    
    const previewWords = wordlist.slice(0, maxPreviewWords);
    const totalWords = wordlist.length;
    
    let previewText = `Generated ${totalWords.toLocaleString()} words total.\n\n`;
    previewText += `Preview (first ${Math.min(maxPreviewWords, totalWords)} words):\n\n`;
    previewText += previewWords.join('\n');
    
    if (totalWords > maxPreviewWords) {
        previewText += `\n\n... and ${(totalWords - maxPreviewWords).toLocaleString()} more words`;
    }
    
    previewArea.textContent = previewText;
}

/**
 * Throttled version of generateAndPreview to prevent UI blocking
 * Updates preview at most once every 300ms
 */
function generateAndPreviewThrottled() {
    // Clear existing timeout
    if (throttleTimeout) {
        clearTimeout(throttleTimeout);
    }
    
    // Set new timeout for throttled execution
    throttleTimeout = setTimeout(async () => {
        try {
            const wordlist = await generateWordlist();
            updatePreview(wordlist);
        } catch (error) {
            console.error('Error in throttled preview update:', error);
        }
    }, 300); // 300ms throttle
}

/**
 * Generate wordlist and update preview (immediate version for non-throttled calls)
 */
async function generateAndPreview() {
    try {
        const wordlist = await generateWordlist();
        updatePreview(wordlist);
    } catch (error) {
        console.error('Error in preview update:', error);
    }
}

// ============================================================================
// DOWNLOAD FUNCTIONALITY
// ============================================================================

/**
 * Download the generated wordlist as a .txt file
 * Optimized for extremely large wordlists using streaming
 */
function downloadWordlist() {
    if (generatedWordlist.length === 0) {
        alert('No wordlist generated yet. Please generate a wordlist first.');
        return;
    }
    
    if (isDownloading) {
        alert('Download already in progress. Please wait for the current download to complete.');
        return;
    }
    
    isDownloading = true;
    
    // Disable download button during download
    const downloadButton = document.querySelector('button[onclick="downloadWordlist()"]');
    if (downloadButton) {
        downloadButton.disabled = true;
        downloadButton.textContent = 'Downloading...';
    }
    
    try {
        // Create filename with timestamp
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
        const filename = `wordlist_${timestamp}.txt`;
        
        // For very large wordlists, use streaming approach
        if (generatedWordlist.length > 1000000) {
            console.log('Large wordlist detected, using streaming download...');
            downloadLargeWordlist(filename);
        } else {
            // Standard approach for smaller wordlists
            const content = generatedWordlist.join('\n');
            const blob = new Blob([content], { type: 'text/plain' });
            const url = URL.createObjectURL(blob);
            
            const link = document.createElement('a');
            link.href = url;
            link.download = filename;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            
            URL.revokeObjectURL(url);
            
            // Re-enable download button
            if (downloadButton) {
                downloadButton.disabled = false;
                downloadButton.textContent = 'Download .txt File';
            }
            isDownloading = false;
        }
        
        console.log(`Downloaded ${generatedWordlist.length} words to ${filename}`);
        
    } catch (error) {
        console.error('Error downloading wordlist:', error);
        alert('Error downloading wordlist. Please try again.');
        
        // Re-enable download button on error
        if (downloadButton) {
            downloadButton.disabled = false;
            downloadButton.textContent = 'Download .txt File';
        }
        isDownloading = false;
    }
}

/**
 * Download large wordlists using streaming approach to prevent memory issues
 * @param {string} filename - Name of the file to download
 */
function downloadLargeWordlist(filename) {
    const chunkSize = 10000; // Process 10k words at a time
    let currentChunk = 0;
    
    function processChunk() {
        const start = currentChunk * chunkSize;
        const end = Math.min(start + chunkSize, generatedWordlist.length);
        const chunk = generatedWordlist.slice(start, end);
        
        if (chunk.length > 0) {
            const content = chunk.join('\n') + (end < generatedWordlist.length ? '\n' : '');
            const blob = new Blob([content], { type: 'text/plain' });
            const url = URL.createObjectURL(blob);
            
            const link = document.createElement('a');
            link.href = url;
            link.download = filename;
            link.style.display = 'none';
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            
            URL.revokeObjectURL(url);
            
            currentChunk++;
            
            // Continue processing if more chunks remain
            if (end < generatedWordlist.length) {
                setTimeout(processChunk, 10); // Small delay to prevent UI blocking
            } else {
                // Re-enable download button when done
                const downloadButton = document.querySelector('button[onclick="downloadWordlist()"]');
                if (downloadButton) {
                    downloadButton.disabled = false;
                    downloadButton.textContent = 'Download .txt File';
                }
                isDownloading = false;
            }
        }
    }
    
    // Start processing
    processChunk();
}

// ============================================================================
// EVENT LISTENERS AND INITIALIZATION
// ============================================================================

/**
 * Add event listeners for real-time updates with throttling
 */
function addEventListeners() {
    // Get all input elements that should trigger regeneration
    const inputElements = [
        'base-words', 'additional-keywords', 'target-name',
        'capitalize-first', 'leetspeak', 'append-numbers', 'append-years', 'append-date',
        'prefix', 'suffix', 'numbers-only', 'min-digits', 'max-digits'
    ];
    
    inputElements.forEach(id => {
        const element = document.getElementById(id);
        if (element) {
            // Use throttled version for input events to prevent excessive updates
            element.addEventListener('input', generateAndPreviewThrottled);
            element.addEventListener('change', generateAndPreviewThrottled);
        }
    });
}

/**
 * Initialize the wordlist generator
 */
function initializeWordlistGenerator() {
    addEventListeners();
    generateAndPreview(); // Generate initial preview
    console.log('Wordlist Generator initialized with improved performance features');
}

// ============================================================================
// TAB SWITCHING AND OTHER FUNCTIONS
// ============================================================================

/**
 * Tab switching functionality
 * @param {string} tabName - Name of the tab to show
 * @param {Event} event - Optional event object for button highlighting
 */
function showTab(tabName, event) {
    // Hide all tab contents
    const tabContents = document.querySelectorAll('.tab-content');
    tabContents.forEach(content => {
        content.classList.remove('active');
    });

    // Remove active class from all tab buttons
    const tabButtons = document.querySelectorAll('.tab-button');
    tabButtons.forEach(button => {
        button.classList.remove('active');
    });

    // Show selected tab content
    document.getElementById(tabName).classList.add('active');
    
    // Add active class to clicked button only if event exists
    if (event) {
        event.target.classList.add('active');
    }
}

// Placeholder functions for other tabs
function startCrawl() {
    alert('Web crawling functionality will be implemented here');
}

function downloadCrawlResults() {
    alert('Crawl results download functionality will be implemented here');
}

// ============================================================================
// CLEANUP FUNCTIONS
// ============================================================================

/**
 * Clean up timeouts and prevent memory leaks
 */
function cleanup() {
    if (throttleTimeout) {
        clearTimeout(throttleTimeout);
        throttleTimeout = null;
    }
    
    if (chunkedGenerationTimeout) {
        clearTimeout(chunkedGenerationTimeout);
        chunkedGenerationTimeout = null;
    }
    
    // Reset generation and download flags
    isGenerating = false;
    isDownloading = false;
}

// ============================================================================
// ADVANCED FEATURES - TAB 2 IMPLEMENTATION
// ============================================================================

// Global variables for Advanced Features
let advancedWordlist = [];
let advancedThrottleTimeout = null;

/**
 * Toggle collapsible sections
 * @param {string} sectionId - ID of the section to toggle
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
 * Read all Advanced Features inputs
 * @returns {Object} Object containing all advanced form values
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
 * Parse custom leetspeak mappings
 * @param {string} leetspeakInput - Raw leetspeak input string
 * @returns {Object} Parsed leetspeak mapping object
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
 * Apply custom leetspeak transformations
 * @param {string} word - Input word
 * @param {Object} customMappings - Custom leetspeak mappings
 * @returns {Array} Array of leetspeak variations
 */
function applyCustomLeetspeak(word, customMappings) {
    const variations = [word];
    const lowerWord = word.toLowerCase();
    
    for (const [char, replacement] of Object.entries(customMappings)) {
        if (lowerWord.includes(char)) {
            const newVariations = [];
            for (const variation of variations) {
                newVariations.push(variation.replace(new RegExp(char, 'gi'), replacement));
            }
            variations.push(...newVariations);
        }
    }
    
    return [...new Set(variations)];
}

/**
 * Generate word combinations
 * @param {Array} words - Array of base words
 * @param {number} maxLength - Maximum combination length
 * @returns {Array} Array of word combinations
 */
function generateWordCombinations(words, maxLength) {
    const combinations = [];
    
    function generateCombos(current, remaining, length) {
        if (length === 0) {
            combinations.push(current.join(''));
            return;
        }
        
        for (let i = 0; i < remaining.length; i++) {
            generateCombos([...current, remaining[i]], remaining.slice(i + 1), length - 1);
        }
    }
    
    for (let length = 2; length <= maxLength; length++) {
        generateCombos([], words, length);
    }
    
    return combinations;
}

/**
 * Generate word permutations
 * @param {Array} words - Array of base words
 * @param {number} maxLength - Maximum permutation length
 * @returns {Array} Array of word permutations
 */
function generateWordPermutations(words, maxLength) {
    const permutations = [];
    
    function generatePerms(current, remaining, length) {
        if (length === 0) {
            permutations.push(current.join(''));
            return;
        }
        
        for (let i = 0; i < remaining.length; i++) {
            const newRemaining = [...remaining];
            const item = newRemaining.splice(i, 1)[0];
            generatePerms([...current, item], newRemaining, length - 1);
        }
    }
    
    for (let length = 2; length <= maxLength; length++) {
        generatePerms([], words, length);
    }
    
    return permutations;
}

/**
 * Apply pattern templates to words
 * @param {Array} words - Array of base words
 * @param {string} templatesInput - Pattern templates input
 * @param {Array} prefixes - Array of prefixes
 * @param {Array} suffixes - Array of suffixes
 * @returns {Array} Array of generated words from templates
 */
function applyPatternTemplates(words, templatesInput, prefixes, suffixes) {
    if (!templatesInput.trim()) return [];
    
    const templates = templatesInput.split('\n').map(t => t.trim()).filter(t => t);
    const results = [];
    
    for (const template of templates) {
        for (const word of words) {
            // Replace placeholders in template
            let processedTemplate = template
                .replace(/{word}/g, word)
                .replace(/{prefix}/g, prefixes.length > 0 ? prefixes.join('|') : '')
                .replace(/{suffix}/g, suffixes.length > 0 ? suffixes.join('|') : '');
            
            // Handle number and year placeholders
            if (processedTemplate.includes('{number}')) {
                const numbers = generateNumberSuffixes();
                for (const number of numbers) {
                    results.push(processedTemplate.replace(/{number}/g, number));
                }
            } else if (processedTemplate.includes('{year}')) {
                const years = generateYearSuffixes();
                for (const year of years) {
                    results.push(processedTemplate.replace(/{year}/g, year));
                }
            } else {
                results.push(processedTemplate);
            }
        }
    }
    
    return results;
}

/**
 * Apply regex filtering to words
 * @param {Array} words - Array of words to filter
 * @param {string} regexPattern - Regex pattern string
 * @returns {Array} Filtered array of words
 */
function applyRegexFiltering(words, regexPattern) {
    if (!regexPattern.trim()) return words;
    
    try {
        const regex = new RegExp(regexPattern);
        return words.filter(word => regex.test(word));
    } catch (error) {
        console.error('Invalid regex pattern:', error);
        return words; // Return unfiltered if regex is invalid
    }
}

/**
 * Shuffle array using Fisher-Yates algorithm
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

/**
 * Generate advanced wordlist with all features
 * @returns {Promise<Array>} Promise that resolves to generated wordlist
 */
async function generateAdvancedWordlist() {
    const inputs = readAdvancedInputs();
    let words = [];
    
    try {
        // Collect base words
        const baseWords = [];
        
        if (inputs.baseWords) {
            const wordsFromTextarea = inputs.baseWords.split('\n')
                .map(word => word.trim())
                .filter(word => word.length > 0);
            baseWords.push(...wordsFromTextarea);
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
        
        if (baseWords.length === 0) {
            return [];
        }
        
        // Remove duplicates
        words = [...new Set(baseWords)];
        
        // Apply word transformations
        if (inputs.capitalize) {
            words = words.map(word => applyCapitalization(word));
        }
        
        if (inputs.leetspeak) {
            const customMappings = parseCustomLeetspeak(inputs.customLeetspeak);
            const leetspeakWords = [];
            for (const word of words) {
                if (Object.keys(customMappings).length > 0) {
                    leetspeakWords.push(...applyCustomLeetspeak(word, customMappings));
                } else {
                    leetspeakWords.push(...applyLeetspeak(word));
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
        
        // Apply pattern templates
        if (inputs.patternTemplates) {
            const templateWords = applyPatternTemplates(words, inputs.patternTemplates, prefixes, suffixes);
            words = [...new Set([...words, ...templateWords])];
        }
        
        // Generate combinations and permutations
        if (inputs.enableCombinations) {
            const combinations = generateWordCombinations(words, inputs.maxCombinationLength);
            words = [...new Set([...words, ...combinations])];
        }
        
        if (inputs.enablePermutations) {
            const permutations = generateWordPermutations(words, inputs.maxCombinationLength);
            words = [...new Set([...words, ...permutations])];
        }
        
        // Apply regex filtering
        words = applyRegexFiltering(words, inputs.regexPattern);
        
        // Apply shuffling
        if (inputs.enableShuffle) {
            words = shuffleArray(words);
        }
        
        // Remove final duplicates and sort
        advancedWordlist = [...new Set(words)].sort();
        
    } catch (error) {
        console.error('Error generating advanced wordlist:', error);
        advancedWordlist = [];
    }
    
    return advancedWordlist;
}

/**
 * Update advanced preview with generated words
 * @param {Array} wordlist - Array of generated words
 */
function updateAdvancedPreview(wordlist) {
    const previewArea = document.getElementById('advanced-preview');
    const maxPreviewWords = 100;
    
    if (wordlist.length === 0) {
        previewArea.textContent = 'No words generated. Please add some base words and configure options.';
        return;
    }
    
    const previewWords = wordlist.slice(0, maxPreviewWords);
    const totalWords = wordlist.length;
    
    let previewText = `Generated ${totalWords.toLocaleString()} words total.\n\n`;
    previewText += `Preview (first ${Math.min(maxPreviewWords, totalWords)} words):\n\n`;
    previewText += previewWords.join('\n');
    
    if (totalWords > maxPreviewWords) {
        previewText += `\n\n... and ${(totalWords - maxPreviewWords).toLocaleString()} more words`;
    }
    
    previewArea.textContent = previewText;
}

/**
 * Throttled version of advanced preview update
 */
function updateAdvancedPreviewThrottled() {
    if (advancedThrottleTimeout) {
        clearTimeout(advancedThrottleTimeout);
    }
    
    advancedThrottleTimeout = setTimeout(async () => {
        try {
            const wordlist = await generateAdvancedWordlist();
            updateAdvancedPreview(wordlist);
        } catch (error) {
            console.error('Error in throttled advanced preview update:', error);
        }
    }, 300);
}

/**
 * Download advanced wordlist
 */
function downloadAdvancedWordlist() {
    if (advancedWordlist.length === 0) {
        alert('No advanced wordlist generated yet. Please generate a wordlist first.');
        return;
    }
    
    try {
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
        const filename = `advanced_wordlist_${timestamp}.txt`;
        
        const content = advancedWordlist.join('\n');
        const blob = new Blob([content], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        
        URL.revokeObjectURL(url);
        
        console.log(`Downloaded ${advancedWordlist.length} advanced words to ${filename}`);
        
    } catch (error) {
        console.error('Error downloading advanced wordlist:', error);
        alert('Error downloading advanced wordlist. Please try again.');
    }
}

/**
 * Add event listeners for Advanced Features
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
 * Initialize Advanced Features
 */
function initializeAdvancedFeatures() {
    addAdvancedEventListeners();
    updateAdvancedPreviewThrottled();
    console.log('Advanced Features initialized');
}

// ============================================================================
// INITIALIZATION
// ============================================================================

// Initialize the page when DOM is loaded
document.addEventListener('DOMContentLoaded', function() {
    initializeWordlistGenerator();
    initializeAdvancedFeatures();
});

// Cleanup on page unload
window.addEventListener('beforeunload', cleanup);