import { MAX_FILE_SIZE } from "@/lib/constants";
import { clerkClient } from "@clerk/nextjs/server";
import { handleUpload, HandleUploadBody } from "@vercel/blob/client";
import { NextResponse } from "next/server";

export async function POST(request: Request): Promise<NextResponse> {
    const body = (await request.json()) as HandleUploadBody;

    try {
        const jsonResponse = await handleUpload({
            token: process.env.BLOB_READ_WRITE_TOKEN,
            body,
            request,
            onBeforeGenerateToken: async () => {
                // FIX: middleware.ts ke bina auth() kaam nahi karta.
                // authenticateRequest() seedha request ko manually verify karta hai,
                // isliye middleware ki zaroorat nahi.
                const client = await clerkClient();
                const requestState = await client.authenticateRequest(request, {
                    authorizedParties: ['http://localhost:3000'],
                });

                if (!requestState.isSignedIn) {
                    throw new Error('Unauthorized: User not authenticated');
                }

                const { userId } = requestState.toAuth();

                return {
                    allowedContentTypes: ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'],
                    addRandomSuffix: true,
                    maximumSizeInBytes: MAX_FILE_SIZE,
                    tokenPayload: JSON.stringify({ userId })
                }
            },
            onUploadCompleted: async ({ blob, tokenPayload }) => {   // ✅ sahi spelling
                console.log('File uploaded to blob: ', blob.url)

                const payload = tokenPayload ? JSON.parse(tokenPayload) : null
                const userId = payload?.userId;

                // TODO: PostHog
            }
        });

        return NextResponse.json(jsonResponse)
    } catch (e) {
        const message = e instanceof Error ? e.message : "An unknown error occured";
        const status = message.includes('Unauthorized') ? 401 : 500;
        return NextResponse.json({ error: message }, { status });
    }
}