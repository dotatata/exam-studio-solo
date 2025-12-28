
import fs from 'fs';
import pdf from 'pdf-parse';

const dataBuffer = fs.readFileSync('./三年级复习内容（上）.pdf');

pdf(dataBuffer).then(function(data) {
    // number of pages
    console.log('Pages:', data.numpages);
    // text content
    const text = data.text;
    
    // Simple processing: split by newline, filter empty
    const lines = text.split('\n').map(l => l.trim()).filter(l => l.length > 0);
    
    fs.writeFileSync('./src/data/raw-text.json', JSON.stringify({ lines }, null, 2));
    console.log('Text extracted to src/data/raw-text.json');
});
