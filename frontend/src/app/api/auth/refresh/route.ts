import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import axios from 'axios';

export async function POST() {
    try {
        const cookieStore = await cookies();
        const refreshToken = cookieStore.get('refresh_token')?.value;

        if (!refreshToken) {
            return NextResponse.json({ message: 'No refresh token found' }, { status: 401 });
        }

        const backendUrl = process.env.NEXT_PUBLIC_BACKEND_API_URL;

        try {
            const response = await axios.post(`${backendUrl}/auth/refresh-token`, {
                refreshToken: refreshToken
            });

            if (response.data?.data?.access_token) {
                return NextResponse.json({
                    data: {
                        accessToken: response.data.data.access_token
                    }
                });
            }

            return NextResponse.json(null, { status: 401 });
        } catch (error) {
            // console.error("Refresh proxy error", error);
            return NextResponse.json(null, { status: 401 });
        }
    } catch (error) {
        return NextResponse.json(null, { status: 500 });
    }
}
