import React from 'react';
import { Box, Avatar } from '@mui/material';

export const GroupAvatarComposite = ({ participants, size = 40 }: {
    participants: Array<{
        user: {
            _id: string;
            avatar?: string;
            firstName?: string;
            lastName?: string;
            username?: string;
        };
    }>;
    size?: number;
}) => {
    // Hiển thị TẤT CẢ thành viên (bao gồm cả user)
    const allParticipants = participants;
    const itemSize = size / 2 - 2;

    // 2 người: 2 góc
    if (allParticipants.length === 2) {
        const positions = [
            { top: 0, left: 0 },
            { bottom: 0, right: 0 },
        ];
        return (
            <Box sx={{ position: 'relative', width: size, height: size }}>
                {allParticipants.map((p, idx) => (
                    <Avatar
                        key={p.user._id}
                        src={p.user.avatar}
                        sx={{
                            width: itemSize,
                            height: itemSize,
                            position: 'absolute',
                            ...positions[idx],
                            border: '2px solid white',
                            boxSizing: 'content-box',
                        }}
                    />
                ))}
            </Box>
        );
    }

    // 3 người: 3 góc tam giác
    if (allParticipants.length === 3) {
        const positions = [
            { top: 0, left: '50%', transform: 'translateX(-50%)' },
            { bottom: 0, left: 0 },
            { bottom: 0, right: 0 },
        ];
        return (
            <Box sx={{ position: 'relative', width: size, height: size }}>
                {allParticipants.map((p, idx) => (
                    <Avatar
                        key={p.user._id}
                        src={p.user.avatar}
                        sx={{
                            width: itemSize,
                            height: itemSize,
                            position: 'absolute',
                            ...positions[idx],
                            border: '2px solid white',
                            boxSizing: 'content-box',
                        }}
                    />
                ))}
            </Box>
        );
    }

    // 4 người: 4 góc, đủ 4 avatar
    if (allParticipants.length === 4) {
        const positions = [
            { top: 0, left: 0 },
            { top: 0, right: 0 },
            { bottom: 0, left: 0 },
            { bottom: 0, right: 0 },
        ];
        return (
            <Box sx={{ position: 'relative', width: size, height: size }}>
                {allParticipants.map((p, idx) => (
                    <Avatar
                        key={p.user._id}
                        src={p.user.avatar}
                        sx={{
                            width: itemSize,
                            height: itemSize,
                            position: 'absolute',
                            ...positions[idx],
                            border: '2px solid white',
                            boxSizing: 'content-box',
                        }}
                    />
                ))}
            </Box>
        );
    }

    // 5+ người: 4 góc, 3 avatar + số còn lại
    const positions = [
        { top: 0, left: 0 },
        { top: 0, right: 0 },
        { bottom: 0, left: 0 },
        { bottom: 0, right: 0 },
    ];
    const remaining = allParticipants.length - 3;

    return (
        <Box sx={{ position: 'relative', width: size, height: size }}>
            {allParticipants.slice(0, 3).map((p, idx) => (
                <Avatar
                    key={p.user._id}
                    src={p.user.avatar}
                    sx={{
                        width: itemSize,
                        height: itemSize,
                        position: 'absolute',
                        ...positions[idx],
                        border: '2px solid white',
                        boxSizing: 'content-box',
                    }}
                />
            ))}
            {/* Góc thứ 4: số còn lại */}
            <Box
                sx={{
                    position: 'absolute',
                    ...positions[3],
                    width: itemSize,
                    height: itemSize,
                    borderRadius: '50%',
                    bgcolor: '#e4e6eb',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    border: '2px solid white',
                    boxSizing: 'content-box',
                    fontSize: itemSize * 0.5,
                    fontWeight: 600,
                    color: '#050505',
                }}
            >
                +{remaining}
            </Box>
        </Box>
    );
};
