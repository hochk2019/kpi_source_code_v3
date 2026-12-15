import React from 'react';

function areResetKeysEqual(previousKeys = [], nextKeys = []) {
  if (previousKeys.length !== nextKeys.length) {
    return false;
  }

  return previousKeys.every((value, index) => Object.is(value, nextKeys[index]));
}

function DefaultFallback({
  error,
  level = 'panel',
  title = 'Trang này gặp lỗi',
  description = 'Tải lại trang. Nếu vẫn lỗi, báo quản trị viên kèm thời điểm xảy ra.',
  resetLabel = 'Tải lại trang',
}) {
  const wrapperClassName =
    level === 'page'
      ? 'mx-auto my-10 flex max-w-3xl flex-col gap-4 rounded-3xl border border-[color:var(--ds-destructive)]/40 bg-[color:var(--ds-surface-card)] p-6 shadow-sm'
      : 'flex flex-col gap-4 rounded-2xl border border-[color:var(--ds-destructive)]/40 bg-[color:var(--ds-destructive-soft)] p-4 text-sm shadow-sm';

  return (
    <div className={wrapperClassName} role="alert">
      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--ds-destructive)]">
          Lỗi runtime
        </p>
        <h2 className="text-lg font-semibold text-[color:var(--ds-text-primary)]">{title}</h2>
        <p className="text-sm text-[color:var(--ds-text-secondary)]">{description}</p>
        {error?.message ? (
          <p className="text-xs text-[color:var(--ds-text-muted)]">Chi tiết kỹ thuật: {error.message}</p>
        ) : null}
      </div>
      <div>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="rounded-lg border border-[color:var(--ds-destructive)]/40 bg-[color:var(--ds-surface-card)] px-3 py-2 text-sm font-medium text-[color:var(--ds-destructive)] transition hover:bg-[color:var(--ds-destructive-soft)]"
        >
          {resetLabel}
        </button>
      </div>
    </div>
  );
}

class RuntimeErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = {
      error: null,
    };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, errorInfo) {
    this.props.onError?.(error, errorInfo);
  }

  componentDidUpdate(prevProps) {
    if (this.state.error && !areResetKeysEqual(prevProps.resetKeys, this.props.resetKeys)) {
      this.resetErrorBoundary();
    }
  }

  resetErrorBoundary = () => {
    this.setState({ error: null });
    this.props.onReset?.();
  };

  render() {
    const {
      children,
      fallback,
      level,
      title,
      description,
      resetLabel,
    } = this.props;

    if (this.state.error) {
      if (typeof fallback === 'function') {
        return fallback({
          error: this.state.error,
          reset: this.resetErrorBoundary,
        });
      }

      return (
        <DefaultFallback
          error={this.state.error}
          level={level}
          title={title}
          description={description}
          resetLabel={resetLabel}
        />
      );
    }

    return children;
  }
}

export default RuntimeErrorBoundary;
