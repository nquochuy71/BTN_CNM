import React from 'react';
import { Stack } from 'expo-router';

export default function AuthLayout() {
    return (
        <Stack screenOptions={{ headerShown: false }}>
            <Stack.Screen name="login" />
            <Stack.Screen name="signup" />
            <Stack.Screen name="forgot-password" options={{ presentation: 'modal' }} />
            <Stack.Screen name="verify-otp" options={{ presentation: 'modal' }} />
            <Stack.Screen name="qr-login" options={{ presentation: 'modal' }} />
            <Stack.Screen name="verify-setup" />
            <Stack.Screen name="mfa-verify" />
            <Stack.Screen name="account-locked" />
        </Stack>
    );
}
