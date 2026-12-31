import { useState, useEffect, useRef, RefObject } from 'react';
import type { ActionSidebarRef } from '../../features/actions';
import type { HistorySidebarRef } from '../../features/history';

export const useResize = (
    isModalOpen: boolean,
    isHistorySidebarOpen: boolean,
    actionSidebarRef: RefObject<ActionSidebarRef | null>,
    historySidebarRef: RefObject<HistorySidebarRef | null>
) => {
    const [isResizing, setIsResizing] = useState(false);
    const [showResizeButtons, setShowResizeButtons] = useState(false);
    const [isCloseResizeButtonHovered, setIsCloseResizeButtonHovered] = useState(false);
    const [resizeDirection, setResizeDirection] = useState<'left' | 'right' | null>(null);
    const resizeIntervalRef = useRef<number | null>(null);

    useEffect(() => {
        if (isResizing) {
            document.body.classList.add('resizing-sidebar');
        } else {
            document.body.classList.remove('resizing-sidebar');
        }
    }, [isResizing]);

    useEffect(() => () => {
        if (resizeIntervalRef.current !== null) {
            window.clearInterval(resizeIntervalRef.current);
            resizeIntervalRef.current = null;
        }
        document.body.classList.remove('resizing-sidebar');
    }, []);

    useEffect(() => {
        if (isResizing) {
            setShowResizeButtons(true);
        }
    }, [isResizing]);

    useEffect(() => {
        if (!isModalOpen && !isHistorySidebarOpen) {
            setShowResizeButtons(false);
        }
    }, [isModalOpen, isHistorySidebarOpen]);

    useEffect(() => {
        if (!isResizing) {
            setResizeDirection(null);
        }
    }, [isResizing]);

    const handleResizeClick = (direction: 'left' | 'right') => {
        const step = 10;
        const multiplier = direction === 'left' ? 1 : -1;
        const change = step * multiplier;

        if (isModalOpen && actionSidebarRef.current) {
            actionSidebarRef.current.setWidth(actionSidebarRef.current.getWidth() + change);
        }

        if (isHistorySidebarOpen && historySidebarRef.current) {
            historySidebarRef.current.setWidth(historySidebarRef.current.getWidth() + change);
        }
    };

    const handleResizeMouseDown = (direction: 'left' | 'right') => {
        if (resizeIntervalRef.current !== null) window.clearInterval(resizeIntervalRef.current);
        handleResizeClick(direction);
        resizeIntervalRef.current = window.setInterval(() => handleResizeClick(direction), 50);
    };

    const handleResizeMouseUp = () => {
        if (resizeIntervalRef.current !== null) window.clearInterval(resizeIntervalRef.current);
        resizeIntervalRef.current = null;
    };

    const handleCloseResizeButtons = () => setShowResizeButtons(false);

    return { isResizing, setIsResizing, showResizeButtons, isCloseResizeButtonHovered, setIsCloseResizeButtonHovered, resizeDirection, setResizeDirection, handleResizeMouseDown, handleResizeMouseUp, handleCloseResizeButtons };
};