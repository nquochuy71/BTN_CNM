const fs = require('fs');
const lines = fs.readFileSync('src/components/chats/AreaChatMessage.tsx', 'utf8').split('\n');

for(let i = 2500; i < 3500; i++) {
    if (lines[i] && lines[i].includes('variant="caption"') && lines[i+1] && lines[i+1].includes("color: '#7589a3'")) {
        console.log("Timestamp starts at line:", i + 1);
        break;
    }
}
