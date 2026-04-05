const fs = require('fs');
const path = 'src/components/chats/AreaChatMessage.tsx';
let lines = fs.readFileSync(path, 'utf8').split('\n');

// 1. Find the timestamp block
let startIdx = lines.findIndex(l => l.includes('<Typography') && l.includes('variant=\"caption\"'));
if (startIdx === -1) {
    // maybe split on multiple lines?
    startIdx = lines.findIndex((l, i) => l.includes('<Typography') && lines[i+1] && lines[i+1].includes('variant=\"caption\"'));
}

let endIdx = -1;
// Read Receipts is exactly after the timestamp. Find where readReceipts ends.
let rrIdx = lines.findIndex((l, i) => i > startIdx && l.includes('Object.values(readReceipts).filter'));
for (let i = rrIdx; i < lines.length; i++) {
    if (lines[i].includes(')}')) {
        endIdx = i; // This is the end of readReceipts block
        break;
    }
}

if (startIdx !== -1 && endIdx !== -1) {
    console.log(`Found block from ${startIdx} to ${endIdx}`);
    let blockToMove = lines.slice(startIdx, endIdx + 1);
    
    // Target location is AFTER the two closing </Box> tags that currently follow the block
    // lines[endIdx+1] -> blank
    // lines[endIdx+2] -> </Box> (message content wrap)
    // lines[endIdx+3] -> blank
    // lines[endIdx+4] -> </Box> (row wrap)
    
    lines.splice(startIdx, endIdx - startIdx + 1);
    
    // Now the target indices have shifted.
    // The </Box> (row wrap) was at endIdx + 4. Now it's at endIdx + 4 - (length).
    // Let's insert after it.
    let insertIdx = endIdx + 4 - (endIdx - startIdx + 1) + 1;
    
    lines.splice(insertIdx, 0, ...blockToMove);
    
    fs.writeFileSync(path, lines.join('\n'));
    console.log('Layout fixed successfully programmatically!');
} else {
    console.log('Could not find exact block boundaries.');
}
