
import fs from 'fs';

// Load raw text
const rawData = JSON.parse(fs.readFileSync('./src/data/raw-text.json', 'utf-8'));
const lines = rawData.lines;

// Load images map
let pageImages = [];
try {
    if (fs.existsSync('./src/data/page-images.json')) {
        pageImages = JSON.parse(fs.readFileSync('./src/data/page-images.json', 'utf-8'));
    }
} catch (e) {
    console.log('No page-images.json found or invalid.');
}

// Since we don't have exact page mapping in raw-text.json (pdf-parse gives text stream),
// we will distribute images to sections roughly.
// Or better: In a real scenario, we should have extracted text WITH page numbers.
// Current extract-questions.js (pdf-parse) gives full text.
// Let's assume we distribute images evenly or just assign all images of Page X to the first question that seems to belong to Page X?
// Limitation: We don't know which line is on which page from raw-text.json (it's just an array of strings).
// Hack: We will assign ALL images to a "Reference Images" section or just attach them to random questions?
// No, the user said "Some knowledge points are displayed as images".
// Since we can't link them accurately without OCR or better PDF parsing,
// We will simply collect ALL extracted images and create a special "Image Questions" section 
// OR attach images to questions if we can guess.

// But wait, the user said "Review material ... contains images".
// Let's just create a new Section called "图解知识点" (Illustrated Knowledge Points)
// and put all images there as "Read Only" or "Identification" questions if possible?
// Or just display them.
// Requirement: "Please paste the picture into the title".
// So I will convert images into Question Items where the "Question" is the Image, and maybe "Answer" is "Describe this"?
// But I don't know what the image is.
// So, I will just attach images to the "Questions" list.
// Maybe simply intersperse them?
// Let's go with: Add a field `images` to the Section. 
// Since we can't map, we will add all images to the *end* of the question list as "Visual Review".

// Update: User wants "Multiple Choice".

const sections = [];
let currentSection = null;

// Helper to determine if a line is a start of a new item
function getLineType(line) {
    line = line.trim();
    if (/^[一二三四五六七八九十]+、/.test(line)) return 'section';
    if (/^\d+\./.test(line)) return 'item'; // 1. ...
    if (/^（\d+）/.test(line) || /^\(\d+\)/.test(line)) return 'subitem'; // (1) ...
    if (/^[^：:]{1,10}[：:]/.test(line)) return 'subitem'; // Short header with colon
    return 'text';
}

// First pass: Merge lines
const mergedLines = [];
let buffer = '';

lines.forEach((line, index) => {
    line = line.trim();
    if (!line) return;

    const type = getLineType(line);
    
    if (type === 'section' || type === 'item' || type === 'subitem') {
        if (buffer) mergedLines.push(buffer);
        buffer = line;
    } else {
        if (buffer) {
            buffer += line;
        } else {
            buffer = line;
        }
    }
});
if (buffer) mergedLines.push(buffer);

// Second pass: Parse into structure
let globalId = 1;
const allAnswers = []; // Store all answers for random distractors

mergedLines.forEach(line => {
    const type = getLineType(line);
    
    if (type === 'section') {
        currentSection = {
            title: line,
            questions: []
        };
        sections.push(currentSection);
    } else {
        if (!currentSection) {
            currentSection = { title: "其他", questions: [] };
            sections.push(currentSection);
        }

        const q = generateQuestionStructure(line, globalId++);
        if (q) {
            currentSection.questions.push(q);
            if (q.answer) allAnswers.push(q.answer);
        }
    }
});

// Third Pass: Generate Options (Distractors)
sections.forEach(section => {
    section.questions.forEach(q => {
        if (q.type === 'mcq') {
            // Pick 3 distractors
            const distractors = new Set();
            let attempts = 0;
            while (distractors.size < 3 && attempts < 50) {
                const randomAns = allAnswers[Math.floor(Math.random() * allAnswers.length)];
                if (randomAns !== q.answer && randomAns.length < 50) { // Avoid super long answers as options
                    distractors.add(randomAns);
                }
                attempts++;
            }
            
            // If not enough, fill with generic placeholder or just have fewer options
            if (distractors.size < 3) {
                distractors.add("以上都不是");
                distractors.add("不确定");
            }
            
            q.options = Array.from(distractors);
            q.options.push(q.answer);
            // Shuffle options
            q.options.sort(() => Math.random() - 0.5);
        }
    });
});

// Add Images to the end of sections or as a new section
// Since we don't know where they belong, let's create a "Visual Review" section
// Or try to distribute them if we had page info.
// We only have `pageImages` = [{pageIndex: 1, images: [...]}, ...]
// And we have no idea which text is on which page.
// Let's just append all images to a new Section "图解复习"
const imageQuestions = [];
pageImages.forEach(p => {
    p.images.forEach(imgUrl => {
        imageQuestions.push({
            id: globalId++,
            type: 'image',
            imageUrl: imgUrl,
            text: `Page ${p.pageIndex} 插图`
        });
    });
});

if (imageQuestions.length > 0) {
    sections.push({
        title: "图解复习 (相关图片)",
        questions: imageQuestions
    });
}

function generateQuestionStructure(text, id) {
    // Strategy: Find delimiter to split Question and Answer
    let answer = null;
    let questionText = text;
    
    // Regex matchers
    const colonMatch = text.match(/[：:]/);
    const includeMatch = text.match(/包括/);
    const isMatch = text.match(/是/);
    const suchAsMatch = text.match(/[如|例如]/);
    
    let splitIndex = -1;
    let splitLen = 0;
    
    if (colonMatch) {
        splitIndex = colonMatch.index;
        splitLen = 1;
    } else if (includeMatch) {
        splitIndex = includeMatch.index;
        splitLen = 2;
    } else if (isMatch) {
        splitIndex = isMatch.index;
        splitLen = 1;
    } else if (suchAsMatch) {
        splitIndex = suchAsMatch.index;
        splitLen = 1;
        if (text[splitIndex] === '例') splitLen = 2;
    }
    
    if (splitIndex > -1 && splitIndex < text.length - 1) {
        questionText = text.substring(0, splitIndex + splitLen);
        answer = text.substring(splitIndex + splitLen).trim();
    } else {
        // Fallback: parenthesis
        const parenMatch = text.match(/[（(](.+?)[）)]/);
        if (parenMatch && parenMatch[1].length > 1 && !/^\d+$/.test(parenMatch[1])) {
             questionText = text.replace(parenMatch[1], "______");
             answer = parenMatch[1];
        } else {
            // Fallback: Last part
            const len = text.length;
            if (len > 5) {
                const cut = Math.floor(len * 0.7);
                questionText = text.substring(0, cut) + "______";
                answer = text.substring(cut).trim();
            }
        }
    }

    if (!answer || answer.length < 1) {
        // Just text, no question
        return {
            id,
            type: 'text',
            content: text
        };
    }

    return {
        id,
        type: 'mcq',
        question: questionText,
        answer: answer,
        fullText: text
    };
}

fs.writeFileSync('./src/data/questions.json', JSON.stringify(sections, null, 2));
console.log('Questions generated in src/data/questions.json');
