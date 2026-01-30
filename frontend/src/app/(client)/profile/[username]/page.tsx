import ProfilePage from '@/components/profile/ProfilePage';

export async function generateStaticParams() {
    return [{ username: 'placeholder' }];
}

export default async function Profile({ params }: { params: Promise<{ username: string }> }) {
    const { username } = await params;
    return <ProfilePage userName={username} />;
}
