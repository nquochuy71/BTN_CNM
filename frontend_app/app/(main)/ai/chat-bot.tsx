import { View, Text, StyleSheet } from 'react-native';

export default function AICompaionScreen() {
    return (
        <View style={styles.container}>
            <Text style={styles.title}>Trợ lý AI</Text>
            <Text>Màn hình chat với AI Bot</Text>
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
