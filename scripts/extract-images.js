
import { PDFDocument, PDFName, PDFRawStream, PDFStream } from 'pdf-lib';
import fs from 'fs';
import path from 'path';

const pdfPath = './三年级复习内容（上）.pdf';
const outputDir = './public/images';

async function extractImages() {
  const pdfBytes = fs.readFileSync(pdfPath);
  const pdfDoc = await PDFDocument.load(pdfBytes);
  const pages = pdfDoc.getPages();
  const pageImages = []; // Array of { pageIndex, images: [filenames] }

  let imageCounter = 1;

  for (let i = 0; i < pages.length; i++) {
    const page = pages[i];
    const { Resources } = page.node.normalizedEntries();
    const xObjects = Resources?.get(PDFName.of('XObject'));
    
    const imagesOnPage = [];

    if (xObjects) {
      const xObjectMap = pdfDoc.context.lookup(xObjects);
      // We need to iterate through keys of the map. 
      // pdf-lib's map structure can be accessed via .dict or .entries() depending on version/internal structure
      // But standard way for PDFDict is .entries()
      
      const keys = xObjectMap.keys(); 
      for (const key of keys) {
        const ref = xObjectMap.get(key);
        const xObject = pdfDoc.context.lookup(ref);
        
        if (xObject instanceof PDFRawStream || xObject instanceof PDFStream) {
             const subtype = xObject.dict.get(PDFName.of('Subtype'));
             if (subtype === PDFName.of('Image')) {
                 const image = xObject;
                 
                 // Determine extension
                 // This is a simplified check. Real extraction needs to handle filters (DCTDecode -> jpg, etc.)
                 const filter = image.dict.get(PDFName.of('Filter'));
                 let ext = 'png';
                 let data = image.contents; // This is compressed data usually
                 
                 // However, pdf-lib doesn't easily give us decoded image bytes ready for disk 
                 // unless we manually handle decompression (e.g. flateDecode) or it's a JPEG (DCTDecode).
                 
                 // If it is DCTDecode, we can just save the buffer as .jpg
                 if (filter === PDFName.of('DCTDecode') || (Array.isArray(filter) && filter.includes(PDFName.of('DCTDecode')))) {
                     ext = 'jpg';
                 } else if (filter === PDFName.of('JPXDecode')) {
                     ext = 'jp2';
                 } else {
                     // If it's pure raw bitmap or FlateDecode (PNG-like), we might need sharp/canvas to convert.
                     // For simplicity, we skip complex conversions in this environment and only save if we can identify it.
                     // Or better: Let's assume most embedded photos are JPEGs.
                     // If it's a PNG (FlateDecode), extracting raw bytes won't be a valid PNG file without headers.
                     
                     // Fallback: We will log it but might fail to display non-JPEGs correctly without a converter.
                     // But let's try to identify if it's a simple case.
                     // For now, let's just save DCTDecode as jpg.
                     // If we encounter others, we might skip or need a heavier library.
                 }
                 
                 if (ext === 'jpg') {
                     const filename = `page_${i + 1}_img_${imageCounter}.${ext}`;
                     const filepath = path.join(outputDir, filename);
                     fs.writeFileSync(filepath, data);
                     imagesOnPage.push(`/images/${filename}`);
                     console.log(`Saved ${filename}`);
                     imageCounter++;
                 } else {
                     console.log(`Skipped non-JPEG image on page ${i+1} (Filter: ${filter})`);
                 }
             }
        }
      }
    }
    
    pageImages.push({
        pageIndex: i + 1, // 1-based
        images: imagesOnPage
    });
  }
  
  fs.writeFileSync('./src/data/page-images.json', JSON.stringify(pageImages, null, 2));
  console.log('Image extraction complete.');
}

extractImages().catch(err => console.error(err));
