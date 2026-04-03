import JoinGroupClient from "./JoinGroupClient";

// Required for Next.js static export with dynamic routes
export function generateStaticParams() {
    return [];
}

export const dynamicParams = false;

export default function JoinGroupPage() {
    return <JoinGroupClient />;
}
