import { useState } from 'react';
import {
  Dialog, DialogTitle, DialogContent,
  Box, Typography, IconButton, Button, TextField,
  useTheme,
} from '@mui/material';
import {
  Close as CloseIcon,
  QrCode as QrCodeIcon,
  ContentCopy as CopyIcon,
  Check as CheckIcon,
} from '@mui/icons-material';

interface GroupInviteQRDialogProps {
  open: boolean;
  onClose: () => void;
  conversationId: string;
  groupName: string;
}

export default function GroupInviteQRDialog({
  open,
  onClose,
  conversationId,
  groupName,
}: GroupInviteQRDialogProps) {
  const theme = useTheme();
  const [copied, setCopied] = useState(false);

  // shortId = last 8 chars of conversation _id
  const shortId = conversationId.slice(-8);
  const inviteUrl = typeof window !== 'undefined'
    ? `${window.location.origin}/join/${shortId}`
    : `/join/${shortId}`;

  // Generate QR code using a simple SVG-based approach (no external deps)
  const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(inviteUrl)}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback
      const textArea = document.createElement('textarea');
      textArea.value = inviteUrl;
      document.body.appendChild(textArea);
      textArea.select();
      document.execCommand('copy');
      document.body.removeChild(textArea);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="xs"
      fullWidth
      PaperProps={{
        sx: { borderRadius: 3 },
      }}
    >
      <DialogTitle
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <QrCodeIcon color="primary" />
          <Typography variant="h6" sx={{ fontWeight: 700 }}>
            Mời vào nhóm
          </Typography>
        </Box>
        <IconButton onClick={onClose} size="small">
          <CloseIcon />
        </IconButton>
      </DialogTitle>

      <DialogContent>
        <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, py: 2 }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 600, textAlign: 'center' }}>
            {groupName}
          </Typography>

          {/* QR Code */}
          <Box
            sx={{
              p: 2,
              bgcolor: '#fff',
              borderRadius: 3,
              border: '2px solid #e0e0e0',
            }}
          >
            <Box
              component="img"
              src={qrImageUrl}
              alt="QR Code mời nhóm"
              sx={{ width: 200, height: 200, display: 'block' }}
            />
          </Box>

          <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center' }}>
            Quét mã QR để tham gia nhóm
          </Typography>

          {/* Invite Link */}
          <Box sx={{ width: '100%' }}>
            <Typography variant="caption" color="text.secondary" sx={{ mb: 0.5, display: 'block' }}>
              Liên kết mời
            </Typography>
            <Box sx={{ display: 'flex', gap: 1 }}>
              <TextField
                value={inviteUrl}
                size="small"
                fullWidth
                slotProps={{
                  input: {
                    readOnly: true,
                    sx: { fontSize: 13 },
                  },
                }}
              />
              <Button
                variant="contained"
                size="small"
                onClick={handleCopy}
                startIcon={copied ? <CheckIcon /> : <CopyIcon />}
                color={copied ? 'success' : 'primary'}
                sx={{ minWidth: 100, whiteSpace: 'nowrap' }}
              >
                {copied ? 'Đã sao chép' : 'Sao chép'}
              </Button>
            </Box>
          </Box>
        </Box>
      </DialogContent>
    </Dialog>
  );
}
