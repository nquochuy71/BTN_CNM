import React from 'react';
import ReelDetailClient from './ReelDetailClient';

export async function generateStaticParams() {
    return [];
}

export default function ReelDetailPage() {
    return <ReelDetailClient />;
}
