import { StyleSheet, Text, View, Button } from 'react-native';
import { useAuthStore } from '../../src/store/useAuthStore';
import { authService } from '../../src/services/authService';

export default function ProfileScreen() {
    const { user, logout } = useAuthStore();

    const handleLogout = async () => {
        try {
            await authService.logout();
        } catch (err) {
            console.log("Logout backend fail", err);
        }
        await logout();
    };

    return (
        <View style={styles.container}>
            <Text style={styles.name}>{user?.fullname}</Text>
            <Text style={styles.username}>@{user?.username}</Text>

            <View style={{ marginTop: 20 }}>
                <Button title="Đăng xuất" onPress={handleLogout} color="red" />
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    name: {
        fontSize: 22,
        fontWeight: 'bold',
    },
    username: {
        fontSize: 16,
        color: 'gray',
        marginTop: 4,
    }
});
