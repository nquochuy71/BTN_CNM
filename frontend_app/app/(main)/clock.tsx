import { StyleSheet, Text, View } from 'react-native';

export default function ClockScreen() {
    return (
        <View style={styles.container}>
            <Text>Khám phá / Nhật ký</Text>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
});
