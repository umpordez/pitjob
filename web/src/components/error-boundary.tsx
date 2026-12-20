import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import i18n from '@/i18n';

interface Props {
    children: ReactNode;
}

interface State {
    error: Error | null;
}

/**
 * A page that breaks says so and offers another try, with the menu
 * still there. Without this, one bad render leaves a blank window.
 */
export class ErrorBoundary extends Component<Props, State> {
    state: State = { error: null };

    static getDerivedStateFromError(error: Error): State {
        return { error };
    }

    componentDidCatch(error: Error, info: ErrorInfo): void {
        console.error('[page] render failed', error, info.componentStack);
    }

    render(): ReactNode {
        const { error } = this.state;
        if (!error) {
            return this.props.children;
        }
        return (
            <div role="alert" className="mx-auto max-w-xl space-y-3 p-10 text-center">
                <p className="font-semibold">{i18n.t('common.broke')}</p>
                <p className="break-words text-sm text-muted-foreground">{error.message}</p>
                <Button size="sm" variant="outline" onClick={() => this.setState({ error: null })}>
                    {i18n.t('common.retry')}
                </Button>
            </div>
        );
    }
}
