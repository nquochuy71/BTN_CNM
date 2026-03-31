export const parseSystemMessage = (content: string, participants: any[], currentUserId: string | undefined): string => {
  if (!content) return content;
  if (!participants || participants.length === 0) return content;

  // We try to find patterns: 
  // "X đã đặt biệt danh cho Y là Z"
  // "X đã xóa biệt danh của Y"
  
  // Find all participant full names
  const names = participants.filter((p: any) => p && p.user).map((p: any) => ({
    userId: p.user._id,
    fullName: `${p.user.firstName} ${p.user.lastName}`.trim()
  }));
  
  // Sort names by length descending to match longest first (to handle names being substrings of others)
  names.sort((a, b) => b.fullName.length - a.fullName.length);
  
  let senderId = null;
  let targetId = null;
  let actionNameRaw = '';
  let targetNameRaw = '';
  let nickname = '';
  let isSet = false;

  // Detect "đã đặt biệt danh cho"
  if (content.includes(' đã đặt biệt danh cho ')) {
    for (const sender of names) {
      if (content.startsWith(`${sender.fullName} đã đặt biệt danh cho `)) {
        senderId = sender.userId;
        actionNameRaw = sender.fullName;
        
        const remainder = content.substring(`${sender.fullName} đã đặt biệt danh cho `.length);
        
        // Now find the targetName
        for (const target of names) {
          if (remainder.startsWith(`${target.fullName} là `)) {
            targetId = target.userId;
            targetNameRaw = target.fullName;
            nickname = remainder.substring(`${target.fullName} là `.length);
            isSet = true;
            break;
          }
        }
        break;
      }
    }
  } else if (content.includes(' đã xóa biệt danh của ')) {
    for (const sender of names) {
      if (content.startsWith(`${sender.fullName} đã xóa biệt danh của `)) {
        senderId = sender.userId;
        actionNameRaw = sender.fullName;
        
        const remainder = content.substring(`${sender.fullName} đã xóa biệt danh của `.length);
        
        // Find targetName
        for (const target of names) {
          if (remainder === target.fullName) {
            targetId = target.userId;
            targetNameRaw = target.fullName;
            break;
          }
        }
        break;
      }
    }
  }

  if (senderId && targetId) {
     const isActionMe = senderId === currentUserId;
     const isTargetMe = targetId === currentUserId;
     
     const actionNameDisplay = isActionMe ? 'Bạn' : actionNameRaw;
     // Tên mục tiêu: Nếu target là mình -> "bạn". Nếu action không phải mình và target Không phải mình -> targetNameRaw (hoặc nickname nếu có) (nhờ hàm parse giữ nguyên raw).
     const targetNameDisplay = isTargetMe ? 'bạn' : targetNameRaw;
     
     if (isSet) {
       return `${actionNameDisplay} đã đặt biệt danh cho ${targetNameDisplay} là ${nickname}`;
     } else {
       return `${actionNameDisplay} đã xóa biệt danh của ${targetNameDisplay}`;
     }
  }
  
  return content; // original if parsing fails
};
