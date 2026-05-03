import { useState } from 'react';
import {
  Dialog, DialogTitle, DialogContent, DialogActions,
  Button, Radio, RadioGroup, FormControlLabel, FormControl,
  TextField, Typography, Box, IconButton, useTheme, Alert,
  CircularProgress,
} from '@mui/material';
import { Close as CloseIcon, ReportProblem as ReportIcon } from '@mui/icons-material';
import {
  reportService,
  ReportCategory,
  REPORT_CATEGORY_LABELS,
} from '@/services/report.service';

interface ReportPostDialogProps {
  open: boolean;
  onClose: () => void;
  postId: string;
  postOwnerId?: string;
}

export default function ReportPostDialog({
  open,
  onClose,
  postId,
  postOwnerId,
}: ReportPostDialogProps) {
  const theme = useTheme();
  const [category, setCategory] = useState<ReportCategory | ''>('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const handleSubmit = async () => {
    if (!category) {
      setError('Vui lòng chọn loại vi phạm');
      return;
    }
    if (!reason.trim()) {
      setError('Vui lòng nhập lý do báo cáo');
      return;
    }

    try {
      setSubmitting(true);
      setError('');
      await reportService.createReport({
        targetType: 'POST',
        targetId: postId,
        category: category as ReportCategory,
        reason: reason.trim(),
        targetOwnerId: postOwnerId,
      });
      setSuccess(true);
      setTimeout(() => {
        handleClose();
      }, 1500);
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Đã xảy ra lỗi');
    } finally {
      setSubmitting(false);
    }
  };

  const handleClose = () => {
    setCategory('');
    setReason('');
    setError('');
    setSuccess(false);
    onClose();
  };

  const categories = Object.entries(REPORT_CATEGORY_LABELS) as [ReportCategory, string][];

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      maxWidth="sm"
      fullWidth
      disableEnforceFocus
      disableAutoFocus
      disableScrollLock
      PaperProps={{
        sx: {
          borderRadius: 3,
          bgcolor: theme.palette.background.paper,
        },
      }}
    >
      <DialogTitle
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          pb: 1,
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <ReportIcon color="error" />
          <Typography variant="h6" sx={{ fontWeight: 700 }}>
            Báo cáo bài viết
          </Typography>
        </Box>
        <IconButton onClick={handleClose} size="small">
          <CloseIcon />
        </IconButton>
      </DialogTitle>

      <DialogContent dividers>
        {success ? (
          <Alert severity="success" sx={{ my: 2 }}>
            Báo cáo đã được gửi thành công! Chúng tôi sẽ xem xét trong thời gian sớm nhất.
          </Alert>
        ) : (
          <>
            {error && (
              <Alert severity="error" sx={{ mb: 2 }}>
                {error}
              </Alert>
            )}

            <Typography
              variant="subtitle2"
              sx={{ mb: 1, fontWeight: 600, color: 'text.secondary' }}
            >
              Chọn loại vi phạm
            </Typography>

            <FormControl component="fieldset" sx={{ width: '100%', mb: 2 }}>
              <RadioGroup
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value as ReportCategory);
                  setError('');
                }}
              >
                {categories.map(([value, label]) => (
                  <FormControlLabel
                    key={value}
                    value={value}
                    control={<Radio size="small" />}
                    label={
                      <Typography sx={{ fontSize: 14 }}>{label}</Typography>
                    }
                    sx={{
                      mx: 0,
                      py: 0.3,
                      px: 1,
                      borderRadius: 1.5,
                      '&:hover': {
                        bgcolor: 'action.hover',
                      },
                    }}
                  />
                ))}
              </RadioGroup>
            </FormControl>

            <Typography
              variant="subtitle2"
              sx={{ mb: 1, fontWeight: 600, color: 'text.secondary' }}
            >
              Mô tả chi tiết
            </Typography>
            <TextField
              multiline
              rows={3}
              fullWidth
              placeholder="Mô tả lý do bạn báo cáo bài viết này..."
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                setError('');
              }}
              inputProps={{ maxLength: 500 }}
              helperText={`${reason.length}/500`}
              sx={{
                '& .MuiOutlinedInput-root': {
                  borderRadius: 2,
                },
              }}
            />
          </>
        )}
      </DialogContent>

      {!success && (
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={handleClose} disabled={submitting}>
            Hủy
          </Button>
          <Button
            variant="contained"
            color="error"
            onClick={handleSubmit}
            disabled={submitting || !category || !reason.trim()}
            startIcon={submitting ? <CircularProgress size={16} /> : <ReportIcon />}
          >
            {submitting ? 'Đang gửi...' : 'Gửi báo cáo'}
          </Button>
        </DialogActions>
      )}
    </Dialog>
  );
}
