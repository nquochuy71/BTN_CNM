import React from 'react';
import PictureAsPdfIcon from '@mui/icons-material/PictureAsPdf';
import DescriptionIcon from '@mui/icons-material/Description';
import ImageIcon from '@mui/icons-material/Image';
import InsertDriveFileIcon from '@mui/icons-material/InsertDriveFile';

/**
 * Trả về icon phù hợp dựa trên file extension hoặc mediaType.
 */
export const getFileIcon = (fileName: string, mediaType?: string) => {
    const extension = fileName.split('.').pop()?.toLowerCase();

    if (mediaType === 'IMAGE') {
        return <ImageIcon sx={{ fontSize: 32, color: '#1877f2' }} />;
    }

    switch (extension) {
        case 'pdf':
            return <PictureAsPdfIcon sx={{ fontSize: 32, color: '#dc2626' }} />;
        case 'doc':
        case 'docx':
            return <DescriptionIcon sx={{ fontSize: 32, color: '#2563eb' }} />;
        case 'csv':
        case 'xls':
        case 'xlsx':
            return <DescriptionIcon sx={{ fontSize: 32, color: '#16a34a' }} />;
        default:
            return <InsertDriveFileIcon sx={{ fontSize: 32, color: '#6b7280' }} />;
    }
};
