import { View, Text, StyleSheet } from 'react-native';

export default function EditProfileScreen() {
    return (
        <View style={styles.container}>
            <Text style={styles.title}>Chỉnh sửa trang cá nhân</Text>
            <Text>Form thay đổi avatar, cover, tên hiển thị, ngày sinh</Text>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        padding: 20,
        justifyContent: 'center',
        alignItems: 'center',
    },
    title: {
        fontSize: 20,
        fontWeight: 'bold',
        marginBottom: 10,
    }
});
