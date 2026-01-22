import { View, Text, StyleSheet } from 'react-native';

export default function CreatePostScreen() {
    return (
        <View style={styles.container}>
            <Text style={styles.title}>Đăng Nhật Ký Mới</Text>
            <Text>Màn hình soạn thảo nội dung, upload ảnh/video</Text>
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
