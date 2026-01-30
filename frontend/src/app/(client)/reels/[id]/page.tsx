import React from 'react';
import ReelDetailClient from './ReelDetailClient';

export async function generateStaticParams() {
    return [{ id: 'placeholder' }];
}

export default function ReelDetailPage() {
    return <ReelDetailClient />;
}
