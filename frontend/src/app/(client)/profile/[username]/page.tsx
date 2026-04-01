import ProfilePage from '@/components/profile/ProfilePage';

export default async function Profile({ params }: { params: Promise<{ username: string }> }) {
    const { username } = await params;
    return <ProfilePage userName={username} />;
}
