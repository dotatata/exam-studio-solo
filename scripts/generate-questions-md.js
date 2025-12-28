
import fs from 'fs';
import { marked } from 'marked';
import path from 'path';

// Read Markdown file
const mdContent = fs.readFileSync('./三年级复习内容.md', 'utf-8');

// Parse Markdown to tokens
const tokens = marked.lexer(mdContent);

const sections = [];
let currentSection = null;
let globalId = 1;
const imageDownloadQueue = [];

// Helper to clean text
function cleanText(text) {
    return text.replace(/\*\*/g, '').replace(/\*/g, '').trim();
}

// Helper to extract question number if present
function extractQuestionNumber(text) {
    const match = text.match(/^(\d+)\./);
    return match ? parseInt(match[1], 10) : null;
}

// We need to collect ALL possible answers first to generate "related" distractors
const sectionAnswers = {}; 

// First pass: Structure the data
tokens.forEach(token => {
    let isSection = false;
    let title = '';

    if (token.type === 'heading') {
        isSection = true;
        title = cleanText(token.text);
    } else if (token.type === 'paragraph' || token.type === 'text') {
        const text = cleanText(token.text);
        if (/^[一二三四五六七八九十]+、/.test(text)) {
            isSection = true;
            title = text;
        }
    }

    if (isSection) {
        currentSection = {
            title: title,
            questions: []
        };
        sections.push(currentSection);
        sectionAnswers[title] = [];
    } else if (token.type === 'list') {
        processList(token, currentSection);
    } else if (token.type === 'paragraph') {
        processParagraph(token, currentSection);
    } else if (token.type === 'table') {
        processTable(token, currentSection);
    }
});

function processList(listToken, section) {
    if (!section) return;
    
    const isOrdered = listToken.ordered;
    const start = listToken.start || 1;

    // Check if list items are just text.
    const items = listToken.items.map(i => cleanText(i.text));
    
    listToken.items.forEach((item, index) => {
        const text = cleanText(item.text);
        
        // Calculate Display ID
        let manualId = null;
        if (isOrdered) {
            manualId = start + index;
        } else {
            manualId = extractQuestionNumber(text);
        }

        // If item has a sublist (like "道德规范" -> list)
        const subListToken = item.tokens.find(t => t.type === 'list');
        
        if (subListToken) {
            // It's a category! e.g. "道德规范"
            const categoryName = text.replace(/[:：].*$/, '');
            const rules = subListToken.items.map(subItem => cleanText(subItem.text));
            
            // Create a Multi-Select Question
            const q = {
                id: globalId++,
                displayId: manualId,
                type: 'multi-select', // New Type!
                question: `以下哪些属于${categoryName}？`,
                answer: rules, // Array of correct strings
                options: [] // We need to generate distractors later
            };
            
            section.questions.push(q);
            // Add to section answers for distractor generation (flattened)
            rules.forEach(r => {
                if (sectionAnswers[section.title]) sectionAnswers[section.title].push(r);
            });
            
            return; // Skip normal processing for this item
        }
        
        // Normal processing for leaf items (if not handled above)
        // If it was a sublist item, we already handled it. 
        
        // If no sublist, it's just a bullet point.
        // Maybe it's part of a top-level list like "1. ... 2. ..."
        if (!subListToken) {
             const q = generateQuestion(text, section.title);
            if (q) {
                if (manualId) q.displayId = manualId;
                section.questions.push(q);
                if (q.answer && sectionAnswers[section.title]) sectionAnswers[section.title].push(q.answer);
            }
        }
    });
}

function processParagraph(token, section) {
    if (!section) return;
    
    const text = cleanText(token.text);
    const manualId = extractQuestionNumber(text);
    
    // Check for Images
    if (token.tokens) {
        token.tokens.forEach(t => {
            if (t.type === 'image') {
                const imgId = globalId++;
                const imgFilename = `img_${imgId}.jpg`;
                const localPath = `/images/review/${imgFilename}`;
                
                // Add to download queue
                imageDownloadQueue.push({
                    url: t.href,
                    filename: imgFilename
                });

                section.questions.push({
                    id: imgId,
                    type: 'image',
                    imageUrl: localPath, // Use local path
                    text: t.text || '复习图片'
                });
            }
        });
    }

    // Process Text (even if it has images, there might be text too)
    // Filter out image markdown from text if needed, but cleanText handles **
    // If text is just the image tag, cleanText(token.text) might be empty or just spaces/newlines
    // But marked usually separates them if mixed?
    // Let's rely on text length
    
    // Skip if text is basically just the image description or empty
    if (text.length > 0 && !text.startsWith('![]') && !text.startsWith('<!--')) {
         const q = generateQuestion(text, section.title);
        if (q) {
            if (manualId) q.displayId = manualId;
            section.questions.push(q);
             if (q.answer) sectionAnswers[section.title].push(q.answer);
        }
    }
}

// ... (processTable and generateQuestion remain mostly the same, skipping for brevity in replacement if possible, but I need to include them to keep file valid)

function processTable(token, section) {
    if (!section) return;
    token.rows.forEach(row => {
        const cells = row.map(cell => cell.tokens.map(t => t.text).join('').trim());
        if (cells.length >= 2) {
            if (cells[0] && cells[1]) {
                const q1 = {
                    id: globalId++,
                    type: 'mcq',
                    question: `${cells[0]} 键的功能或名称是：`,
                    answer: cells[1],
                    options: []
                };
                section.questions.push(q1);
                sectionAnswers[section.title].push(cells[1]);
            }
            if (cells[1] && cells[2]) {
                 const q3 = {
                    id: globalId++,
                    type: 'mcq',
                    question: `${cells[2]}`,
                    answer: cells[0],
                    options: []
                };
                if (cells[2].length > 2) {
                    section.questions.push(q3);
                    sectionAnswers[section.title].push(cells[0]);
                }
            }
        }
    });
}

function generateQuestion(text, sectionTitle) {
    if (!text || text.startsWith('<!--') || text.startsWith('![]')) return null;
    if (text.match(/^一、|二、|三、|四、/)) return null;

    let question = text;
    let answer = null;
    question = question.replace(/^(\d+[\.、]\s*)|(（\d+）\s*)|(\d+\s+)/, '');
    
    const colonMatch = question.match(/[：:]/);
    if (colonMatch) {
        const parts = question.split(/[：:]/);
        if (parts.length >= 2) {
            const potentialQ = parts[0].trim();
            const potentialA = parts.slice(1).join('：').trim();
            if (potentialA.length > 0 && potentialA.length < 100) {
                return {
                    id: globalId++,
                    type: 'mcq',
                    question: potentialQ + "：______",
                    answer: potentialA,
                    options: []
                };
            }
        }
    }
    
    if (question.includes('包括')) {
        const parts = question.split('包括');
        if (parts.length >= 2) {
             return {
                id: globalId++,
                type: 'mcq',
                question: parts[0] + "包括：______",
                answer: parts[1].replace(/[。；;]/g, '').trim(),
                options: []
            };
        }
    }
    
    const isIndex = question.indexOf('是');
    if (isIndex > 2 && isIndex < question.length - 2) {
         const qPart = question.substring(0, isIndex + 1);
         const aPart = question.substring(isIndex + 1);
         return {
            id: globalId++,
            type: 'mcq',
            question: qPart + "______",
            answer: aPart.replace(/[。；;]/g, '').trim(),
            options: []
        };
    }

    const parenMatch = question.match(/[（(](.+?)[）)]/);
    if (parenMatch && parenMatch[1].length > 1 && !/^\d+$/.test(parenMatch[1])) {
        return {
            id: globalId++,
            type: 'mcq',
            question: question.replace(parenMatch[1], "______"),
            answer: parenMatch[1],
            options: []
        };
    }

    return {
        id: globalId++,
        type: 'text',
        content: text
    };
}

// Second Pass: Generate Distractors
sections.forEach(section => {
    const localAnswers = sectionAnswers[section.title] || [];
    
    // Also flatten answers if they are arrays (from multi-select)
    const flatAnswers = [];
    localAnswers.forEach(a => {
        if (Array.isArray(a)) flatAnswers.push(...a);
        else flatAnswers.push(a);
    });

    section.questions.forEach(q => {
        if (q.type === 'mcq') {
            const options = new Set();
            options.add(q.answer);
            const pool = flatAnswers.filter(a => a !== q.answer && a);
            let attempts = 0;
            while (options.size < 4 && attempts < 50) {
                if (pool.length > 0) {
                     const r = pool[Math.floor(Math.random() * pool.length)];
                     if (r) options.add(r);
                } else {
                    break; 
                }
                attempts++;
            }
            if (options.size < 2) {
                 options.add("不确定");
                 options.add("未知");
            }
            q.options = Array.from(options);
            q.options.sort(() => Math.random() - 0.5);
        } else if (q.type === 'multi-select') {
            // Generate distractors for multi-select
            // We need correct answers + some wrong answers
            const correctSet = new Set(q.answer);
            const pool = flatAnswers.filter(a => !correctSet.has(a) && a);
            
            const options = new Set(q.answer);
            
            // Add 2-3 wrong options
            let attempts = 0;
            while (options.size < q.answer.length + 3 && attempts < 50) {
                if (pool.length > 0) {
                     const r = pool[Math.floor(Math.random() * pool.length)];
                     if (r) options.add(r);
                } else {
                    break;
                }
                attempts++;
            }
            
            q.options = Array.from(options);
            q.options.sort(() => Math.random() - 0.5);
        }
    });
});

// Download Images
async function downloadImages() {
    console.log(`Downloading ${imageDownloadQueue.length} images...`);
    for (const item of imageDownloadQueue) {
        if (!item.url || !item.url.startsWith('http')) continue;
        
        try {
            const res = await fetch(item.url);
            if (!res.ok) throw new Error(`Failed to fetch ${item.url}`);
            const buffer = await res.arrayBuffer();
            fs.writeFileSync(`./public/images/review/${item.filename}`, Buffer.from(buffer));
            console.log(`Downloaded ${item.filename}`);
        } catch (err) {
            console.error(`Error downloading ${item.url}:`, err.message);
        }
    }
    
    fs.writeFileSync('./src/data/questions.json', JSON.stringify(sections, null, 2));
    console.log('New questions generated from Markdown (with local images).');
}

downloadImages();
