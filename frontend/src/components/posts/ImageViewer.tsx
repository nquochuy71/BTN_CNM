"use client";

import React, { useMemo } from "react";
import Lightbox from "yet-another-react-lightbox";
import Zoom from "yet-another-react-lightbox/plugins/zoom";
import Download from "yet-another-react-lightbox/plugins/download";
import Counter from "yet-another-react-lightbox/plugins/counter";
import Video from "yet-another-react-lightbox/plugins/video";
import Thumbnails from "yet-another-react-lightbox/plugins/thumbnails";
import "yet-another-react-lightbox/styles.css";
import "yet-another-react-lightbox/plugins/counter.css";
import "yet-another-react-lightbox/plugins/thumbnails.css";
import { MediaItem } from "@/types/post";

interface ImageViewerProps {
    open: boolean;
    onClose: () => void;
    media: MediaItem[];
    initialIndex?: number;
}

export default function ImageViewer({ open, onClose, media, initialIndex = 0 }: ImageViewerProps) {
    const slides = useMemo(() => {
        return media.map((item) => {
            if (item.mediaType === "VIDEO") {
                return {
                    type: "video" as const,
                    width: 1280,
                    height: 720,
                    poster: item.url,
                    sources: [
                        {
                            src: item.url,
                            type: "video/mp4",
                        },
                    ],
                };
            }
            return { src: item.url };
        });
    }, [media]);

    if (!media.length) return null;

    return (
        <Lightbox
            open={open}
            close={onClose}
            slides={slides}
            index={initialIndex}
            plugins={[Zoom, Download, Counter, Video, Thumbnails]}
            zoom={{
                maxZoomPixelRatio: 5,
                scrollToZoom: true,
            }}
            styles={{
                container: { backgroundColor: "rgba(0, 0, 0, 0.92)" },
            }}
            carousel={{ finite: slides.length <= 1 }}
        />
    );
}
