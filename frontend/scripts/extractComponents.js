const fs = require('fs');
const file = 'd:/Course/CNM/pj/Project-Cong-Nghe-Moi-Zalo/frontend/src/components/chats/AreaChatMessage.tsx';
let content = fs.readFileSync(file, 'utf8');
let lines = content.split('\n');

// imports
const importTargetRegex = /import.*AreaChatMessage\.css'/;
const importIndex = lines.findIndex(l => importTargetRegex.test(l));
if (importIndex !== -1 && !content.includes('ChatInputArea')) {
    lines.splice(importIndex + 1, 0, 'import { ChatHeader } from \'./area-chat-message/ChatHeader\';');
    lines.splice(importIndex + 2, 0, 'import { ChatInputArea, MentionUser } from \'./area-chat-message/ChatInputArea\';');
}

// Replace header
let hStart = lines.findIndex(l => l.includes('{/* Header: Avatar, Name, Status, Actions */}'));
let hEnd = lines.findIndex((l, i) => i > hStart && l.includes('{/* Chat Content */}'));
if (hStart !== -1 && hEnd !== -1) {
    const hRepl = `
                    <ChatHeader 
                        selectedConversation={selectedConversation}
                        isDnd={isDnd}
                        anchorElPhoneMenu={anchorElPhoneMenu}
                        handleOpenPhoneMenu={handleOpenPhoneMenu}
                        handleClosePhoneMenu={handleClosePhoneMenu}
                        onSidebarToggle={onSidebarToggle}
                    />
    `;
    lines.splice(hStart, hEnd - hStart, hRepl);
}

// Replace input
let iStart = lines.findIndex(l => l.includes('{isActiveMember ? ('));
let iEnd = lines.findIndex((l, i) => i > iStart && l.includes('{/* Dialog thêm bạn vào nhóm */}'));
if (iStart !== -1 && iEnd !== -1) {
    const iRepl = `
                    <ChatInputArea
                        isActiveMember={isActiveMember}
                        selectedConversation={selectedConversation}
                        displayName={displayName}
                        userId={userId}
                        fileInputRef={fileInputRef}
                        imageInputRef={imageInputRef}
                        handleFileSelect={handleFileSelect}
                        editingMessageId={editingMessageId}
                        editContent={editContent}
                        setEditContent={setEditContent}
                        handleCancelEdit={handleCancelEdit}
                        handleSaveEdit={handleSaveEdit}
                        replyMsg={replyMsg}
                        handleCancelReply={handleCancelReply}
                        richTextMode={richTextMode}
                        setRichTextMode={setRichTextMode}
                        richTextContent={richTextContent}
                        setRichTextContent={setRichTextContent}
                        newMessage={newMessage}
                        setNewMessage={setNewMessage}
                        messageInputRef={messageInputRef}
                        handleMessageInputChange={handleMessageInputChange}
                        setMoreMenuAnchor={setMoreMenuAnchor}
                        emojiPickerAnchor={emojiPickerAnchor}
                        setEmojiPickerAnchor={setEmojiPickerAnchor}
                        emojiPickerOpen={emojiPickerOpen}
                        emojiPickerTab={emojiPickerTab}
                        setEmojiPickerTab={setEmojiPickerTab}
                        handleSendMessage={handleSendMessage}
                        isHoldingQuickReaction={isHoldingQuickReaction}
                        quickReactionSize={quickReactionSize}
                        MIN_EMOJI_SIZE={MIN_EMOJI_SIZE}
                        quickReaction={quickReaction}
                        handleQuickReactionStart={handleQuickReactionStart}
                        handleQuickReactionEnd={handleQuickReactionEnd}
                        mentionOpen={mentionOpen}
                        setMentionOpen={setMentionOpen}
                        mentionAnchorEl={mentionAnchorEl}
                        setMentionAnchorEl={setMentionAnchorEl}
                        filteredMentions={filteredMentions}
                        handleMentionSelect={handleMentionSelect}
                    />
    `;
    lines.splice(iStart, iEnd - iStart, iRepl);
}

fs.writeFileSync(file, lines.join('\n'));
console.log('Finished extractions!');
