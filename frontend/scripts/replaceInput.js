const fs = require('fs');

const files = [
  'd:/Course/CNM/pj/Project-Cong-Nghe-Moi-Zalo/frontend/src/app/auth/login/page.tsx',
  'd:/Course/CNM/pj/Project-Cong-Nghe-Moi-Zalo/frontend/src/app/auth/register/page.tsx',
  'd:/Course/CNM/pj/Project-Cong-Nghe-Moi-Zalo/frontend/src/app/auth/forgot-password/page.tsx',
  'd:/Course/CNM/pj/Project-Cong-Nghe-Moi-Zalo/frontend/src/app/auth/change-password/page.tsx',
  'd:/Course/CNM/pj/Project-Cong-Nghe-Moi-Zalo/frontend/src/app/auth/verify-email/page.tsx'
];

for (const file of files) {
  if (!fs.existsSync(file)) continue;
  let content = fs.readFileSync(file, 'utf8');

  // Fix inputSx
  content = content.replace(/"& fieldset": \{ borderColor: "#e5e7eb" \},/g, '"& fieldset": { borderColor: "#d1d5db" },');
  content = content.replace(/"&:hover fieldset": \{ borderColor: "#d1d5db" \},/g, '"&:hover fieldset": { borderColor: "#9ca3af" },');
  
  content = content.replace(
    /fontSize: "15px",\s+}/g,
    'fontSize: "15px",\n      color: "#111827",\n      fontWeight: 500,\n      "&::placeholder": { color: "#6b7280", opacity: 1 }\n    }'
  );

  // Fix disabled button
  content = content.replace(
    /"&:disabled": \{ bgcolor: "#e5e7eb", color: "#9ca3af"/g,
    '"&:disabled": { bgcolor: "#e2e8f0", color: "#64748b"'
  );

  fs.writeFileSync(file, content);
  console.log('Fixed', file);
}
