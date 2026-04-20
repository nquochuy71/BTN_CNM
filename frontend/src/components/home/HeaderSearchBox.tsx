'use client';

import { useState, useEffect, useRef } from 'react';
import { Box, InputBase, Typography, Paper, List, ListItem, ListItemButton, ListItemAvatar, Avatar, ListItemText, CircularProgress, ClickAwayListener } from '@mui/material';
import { Search as SearchIcon } from '@mui/icons-material';
import { useSearchUsers } from '@/queries/useAccountQueries';
import { useRouter } from 'next/navigation';
import { CLIENT_PATH } from '@/constants/paths';
import { useTheme } from '@mui/material/styles';

function useDebounce<T>(value: T, delay: number): T {
    const [debouncedValue, setDebouncedValue] = useState<T>(value);
    useEffect(() => {
        const handler = setTimeout(() => {
            setDebouncedValue(value);
        }, delay);
        return () => {
            clearTimeout(handler);
        };
    }, [value, delay]);
    return debouncedValue;
}

export default function HeaderSearchBox() {
    const [query, setQuery] = useState('');
    const [showResults, setShowResults] = useState(false);
    const debouncedQuery = useDebounce(query, 500);
    const router = useRouter();
    const theme = useTheme();
    const isDark = theme.palette.mode === 'dark';

    const { data: searchResults, isLoading } = useSearchUsers(debouncedQuery, 5);

    const searchBg = isDark ? 'rgba(255,255,255,0.1)' : '#f0f2f5';
    const searchHoverBg = isDark ? 'rgba(255,255,255,0.15)' : '#e4e6eb';

    const handleFocus = () => {
        setShowResults(true);
    };

    const handleUserClick = (username: string) => {
        setQuery('');
        setShowResults(false);
        router.push(CLIENT_PATH.PROFILE_BY_USERNAME(username));
    };

    return (
        <ClickAwayListener onClickAway={() => setShowResults(false)}>
            <Box sx={{ position: 'relative' }}>
                <Box
                    sx={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: { xs: 'center', sm: 'flex-start' },
                        bgcolor: searchBg,
                        borderRadius: '50px',
                        px: { xs: 1, sm: 2 },
                        height: 40,
                        width: { xs: 40, sm: 220, md: 190, lg: 'auto' },
                        minWidth: { sm: 200, md: 180, lg: 240 },
                        cursor: 'text',
                        '&:hover': { bgcolor: searchHoverBg },
                        transition: 'all 0.2s',
                    }}
                >
                    <SearchIcon sx={{ color: 'text.secondary', mr: { xs: 0, sm: 1 } }} />
                    <InputBase
                        placeholder="Tìm kiếm bằng tên, SĐT..."
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        onFocus={handleFocus}
                        sx={{
                            flex: 1,
                            display: { xs: 'none', sm: 'block' },
                            fontSize: 14,
                            '& .MuiInputBase-input': { p: 0 }
                        }}
                    />
                </Box>

                {showResults && query.trim().length > 0 && (
                    <Paper
                        elevation={4}
                        sx={{
                            position: 'absolute',
                            top: '100%',
                            left: 0,
                            right: 0,
                            mt: 1,
                            minWidth: 280,
                            maxHeight: 400,
                            overflowY: 'auto',
                            zIndex: 1300,
                            borderRadius: 2
                        }}
                    >
                        {isLoading ? (
                            <Box sx={{ display: 'flex', justifyContent: 'center', p: 3 }}>
                                <CircularProgress size={24} />
                            </Box>
                        ) : searchResults && searchResults.length > 0 ? (
                            <List sx={{ p: 0 }}>
                                {searchResults.map((user) => (
                                    <ListItem key={user._id} disablePadding>
                                        <ListItemButton
                                            onClick={() => handleUserClick(user.username)}
                                            sx={{
                                                '&:hover': { bgcolor: 'action.hover' },
                                                px: 2,
                                                py: 1
                                            }}
                                        >
                                            <ListItemAvatar>
                                                <Avatar src={user.avatar} alt={user.firstName} />
                                            </ListItemAvatar>
                                            <ListItemText
                                                primary={<Typography variant="body2" fontWeight="500">{`${user.firstName} ${user.lastName}`}</Typography>}
                                                secondary={<Typography variant="caption" color="text.secondary">{user.phone || `@${user.username}`}</Typography>}
                                            />
                                        </ListItemButton>
                                    </ListItem>
                                ))}
                            </List>
                        ) : (
                            <Box sx={{ p: 2, textAlign: 'center' }}>
                                <Typography variant="body2" color="text.secondary">
                                    Không tìm thấy kết quả nào cho "{query}"
                                </Typography>
                            </Box>
                        )}
                    </Paper>
                )}
            </Box>
        </ClickAwayListener>
    );
}
