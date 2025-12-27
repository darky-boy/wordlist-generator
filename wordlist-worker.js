// ============================================================================
// WORDLIST GENERATION WEB WORKER
// ============================================================================

// Worker state
let isGenerating = false;
let shouldStop = false;

// Memory safety limits
const MAX_SAFE_WORDS = 1000000;
const MAX_COMBINATION_LENGTH = 4;
const MAX_LEETSPEAK_DEPTH = 3;
const CHUNK_SIZE = 1000;

// Leetspeak mappings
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

/**
 * Generate numbers-only wordlist
 */
function* generateNumbersOnly(minDigits, maxDigits) {
    for (let digits = minDigits; digits <= maxDigits; digits++) {
        const maxNumber = Math.pow(10, digits) - 1;
        for (let i = 0; i <= maxNumber; i++) {
            if (shouldStop) return;
            yield i.toString().padStart(digits, '0');
        }
    }
}

/**
 * Generate number suffixes (0-99)
 */
function* generateNumberSuffixes() {
    for (let i = 0; i <= 99; i++) {
        if (shouldStop) return;
        yield i.toString().padStart(2, '0');
    }
}

/**
 * Generate year suffixes (1900-2100)
 */
function* generateYearSuffixes() {
    for (let year = 1900; year <= 2100; year++) {
        if (shouldStop) return;
        yield year.toString();
    }
}

/**
 * Generate date suffixes
 */
function* generateDateSuffixes() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    
    if (shouldStop) return;
    yield year.toString(); // YYYY
    if (shouldStop) return;
    yield year + month; // YYYYMM
    if (shouldStop) return;
    yield year + month + day; // YYYYMMDD
}

/**
 * Apply leetspeak with depth limit
 */
function* applyLeetspeak(word, customMappings = {}, maxDepth = MAX_LEETSPEAK_DEPTH) {
    const mappings = Object.keys(customMappings).length > 0 ? customMappings : leetspeakMap;
    const variations = new Set([word]);
    const queue = [{ word, depth: 0 }];
    
    while (queue.length > 0 && !shouldStop) {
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
 * Generate word combinations (memory-safe)
 */
function* generateWordCombinations(words, maxLength) {
    const safeMaxLength = Math.min(maxLength, MAX_COMBINATION_LENGTH);
    
    function* generateCombos(current, remaining, length) {
        if (length === 0) {
            if (shouldStop) return;
            yield current.join('');
            return;
        }
        
        for (let i = 0; i < remaining.length && !shouldStop; i++) {
            yield* generateCombos([...current, remaining[i]], remaining.slice(i + 1), length - 1);
        }
    }
    
    for (let length = 2; length <= safeMaxLength && !shouldStop; length++) {
        yield* generateCombos([], words, length);
    }
}

/**
 * Generate word permutations (memory-safe)
 */
function* generateWordPermutations(words, maxLength) {
    const safeMaxLength = Math.min(maxLength, MAX_COMBINATION_LENGTH);
    
    function* generatePerms(current, remaining, length) {
        if (length === 0) {
            if (shouldStop) return;
            yield current.join('');
            return;
        }
        
        for (let i = 0; i < remaining.length && !shouldStop; i++) {
            const newRemaining = [...remaining];
            const item = newRemaining.splice(i, 1)[0];
            yield* generatePerms([...current, item], newRemaining, length - 1);
        }
    }
    
    for (let length = 2; length <= safeMaxLength && !shouldStop; length++) {
        yield* generatePerms([], words, length);
    }
}

/**
 * Apply pattern templates
 */
function* applyPatternTemplates(words, templatesInput, prefixes, suffixes) {
    if (!templatesInput.trim()) return;
    
    const templates = templatesInput.split('\n').map(t => t.trim()).filter(t => t);
    
    for (const template of templates) {
        if (shouldStop) return;
        
        for (const word of words) {
            if (shouldStop) return;
            
            let processedTemplate = template
                .replace(/{word}/g, word)
                .replace(/{prefix}/g, prefixes.length > 0 ? prefixes.join('|') : '')
                .replace(/{suffix}/g, suffixes.length > 0 ? suffixes.join('|') : '');
            
            if (processedTemplate.includes('{number}')) {
                for (const number of generateNumberSuffixes()) {
                    if (shouldStop) return;
                    yield processedTemplate.replace(/{number}/g, number);
                }
            } else if (processedTemplate.includes('{year}')) {
                for (const year of generateYearSuffixes()) {
                    if (shouldStop) return;
                    yield processedTemplate.replace(/{year}/g, year);
                }
            } else {
                yield processedTemplate;
            }
        }
    }
}

/**
 * Apply regex filtering
 */
function* applyRegexFiltering(wordGenerator, regexPattern) {
    if (!regexPattern.trim()) {
        yield* wordGenerator;
        return;
    }
    
    try {
        const regex = new RegExp(regexPattern);
        for (const word of wordGenerator) {
            if (shouldStop) return;
            if (regex.test(word)) {
                yield word;
            }
        }
    } catch (error) {
        console.error('Invalid regex pattern:', error);
        yield* wordGenerator;
    }
}

/**
 * Process basic wordlist generation
 */
function* processBasicWordlist(inputs) {
    // Handle numbers-only mode
    if (inputs.numbersOnly) {
        yield* generateNumbersOnly(inputs.minDigits, inputs.maxDigits);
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
        words = words.map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase());
    }
    
    if (inputs.leetspeak) {
        const leetspeakWords = [];
        for (const word of words) {
            for (const leetWord of applyLeetspeak(word)) {
                leetspeakWords.push(leetWord);
            }
        }
        words = [...new Set([...words, ...leetspeakWords])];
    }
    
    // Yield base words
    for (const word of words) {
        if (shouldStop) return;
        yield word;
    }
    
    // Apply prefix and suffix
    if (inputs.prefix || inputs.suffix) {
        for (const word of words) {
            if (shouldStop) return;
            if (inputs.prefix) {
                yield inputs.prefix + word;
            }
            if (inputs.suffix) {
                yield word + inputs.suffix;
            }
            if (inputs.prefix && inputs.suffix) {
                yield inputs.prefix + word + inputs.suffix;
            }
        }
    }
    
    // Append numbers
    if (inputs.appendNumbers) {
        for (const word of words) {
            for (const number of generateNumberSuffixes()) {
                if (shouldStop) return;
                yield word + number;
            }
        }
    }
    
    // Append years
    if (inputs.appendYears) {
        for (const word of words) {
            for (const year of generateYearSuffixes()) {
                if (shouldStop) return;
                yield word + year;
            }
        }
    }
    
    // Append dates
    if (inputs.appendDate) {
        for (const word of words) {
            for (const date of generateDateSuffixes()) {
                if (shouldStop) return;
                yield word + date;
            }
        }
    }
}

/**
 * Process advanced wordlist generation
 */
function* processAdvancedWordlist(inputs) {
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
        words = words.map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase());
    }
    
    if (inputs.leetspeak) {
        const customMappings = parseCustomLeetspeak(inputs.customLeetspeak);
        const leetspeakWords = [];
        for (const word of words) {
            for (const leetWord of applyLeetspeak(word, customMappings)) {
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
        for (const word of words) {
            if (shouldStop) return;
            if (prefixes.length > 0) {
                for (const prefix of prefixes) {
                    yield prefix + word;
                }
            }
            if (suffixes.length > 0) {
                for (const suffix of suffixes) {
                    yield word + suffix;
                }
            }
            if (prefixes.length > 0 && suffixes.length > 0) {
                for (const prefix of prefixes) {
                    for (const suffix of suffixes) {
                        yield prefix + word + suffix;
                    }
                }
            }
        }
    }
    
    // Yield base words
    for (const word of words) {
        if (shouldStop) return;
        yield word;
    }
    
    // Apply pattern templates
    if (inputs.patternTemplates) {
        for (const templateWord of applyPatternTemplates(words, inputs.patternTemplates, prefixes, suffixes)) {
            if (shouldStop) return;
            yield templateWord;
        }
    }
    
    // Generate combinations
    if (inputs.enableCombinations) {
        for (const combo of generateWordCombinations(words, inputs.maxCombinationLength)) {
            if (shouldStop) return;
            yield combo;
        }
    }
    
    // Generate permutations
    if (inputs.enablePermutations) {
        for (const perm of generateWordPermutations(words, inputs.maxCombinationLength)) {
            if (shouldStop) return;
            yield perm;
        }
    }
}

/**
 * Parse custom leetspeak mappings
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
 * Main worker message handler
 */
self.onmessage = function(e) {
    const { type, data } = e.data;
    
    switch (type) {
        case 'START_GENERATION':
            isGenerating = true;
            shouldStop = false;
            startGeneration(data);
            break;
            
        case 'STOP_GENERATION':
            shouldStop = true;
            isGenerating = false;
            self.postMessage({ type: 'GENERATION_STOPPED' });
            break;
            
        case 'PING':
            self.postMessage({ type: 'PONG' });
            break;
    }
};

/**
 * Start wordlist generation
 */
function startGeneration(data) {
    const { mode, inputs } = data;
    
    try {
        let wordGenerator;
        
        if (mode === 'basic') {
            wordGenerator = processBasicWordlist(inputs);
        } else {
            wordGenerator = processAdvancedWordlist(inputs);
        }
        
        // Apply regex filtering if specified
        if (inputs.regexPattern) {
            wordGenerator = applyRegexFiltering(wordGenerator, inputs.regexPattern);
        }
        
        // Process words in chunks
        let wordCount = 0;
        let chunk = [];
        
        for (const word of wordGenerator) {
            if (shouldStop) {
                self.postMessage({ type: 'GENERATION_STOPPED' });
                return;
            }
            
            chunk.push(word);
            wordCount++;
            
            // Send chunk when it reaches the size limit
            if (chunk.length >= CHUNK_SIZE) {
                self.postMessage({
                    type: 'WORDS_CHUNK',
                    data: {
                        words: chunk,
                        totalWords: wordCount,
                        isComplete: false
                    }
                });
                chunk = [];
            }
        }
        
        // Send remaining words
        if (chunk.length > 0) {
            self.postMessage({
                type: 'WORDS_CHUNK',
                data: {
                    words: chunk,
                    totalWords: wordCount,
                    isComplete: true
                }
            });
        }
        
        isGenerating = false;
        self.postMessage({ type: 'GENERATION_COMPLETE', data: { totalWords: wordCount } });
        
    } catch (error) {
        console.error('Worker generation error:', error);
        self.postMessage({ type: 'GENERATION_ERROR', error: error.message });
        isGenerating = false;
    }
}
