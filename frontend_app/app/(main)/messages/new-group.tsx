import { View, Text, StyleSheet } from 'react-native';

export default function NewGroupScreen() {
    return (
        <View style={styles.container}>
            <Text style={styles.title}>Tạo Nhóm Mới</Text>
            <Text>Màn hình chọn thành viên và đặt tên nhóm</Text>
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
