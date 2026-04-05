const fs = require('fs');
const path = 'src/components/chats/AreaChatMessage.tsx';
let lines = fs.readFileSync(path, 'utf8').split('\n');

// My previous script logged: "Found block from 1810 to 3168"
let startIdxOriginal = 1810;
let endIdxOriginal = 3168;
let length = endIdxOriginal - startIdxOriginal + 1; // 1359

// Where was it inserted?
let insertIdx = endIdxOriginal + 4 - length + 1; // 3168 + 4 - 1359 + 1 = 1814

let extracted = lines.splice(insertIdx, length);
lines.splice(startIdxOriginal, 0, ...extracted);

fs.writeFileSync(path, lines.join('\n'));
console.log('Undid the chaotic layout modification!');
