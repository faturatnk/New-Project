import React from 'react';

interface ResponsiveTableWrapperProps {
  children: React.ReactNode;
  className?: string;
}

export const ResponsiveTableWrapper: React.FC<ResponsiveTableWrapperProps> = ({
  children,
  className = '',
}) => {
  return (
    <div
      className={`w-full min-w-0 max-w-full overflow-x-auto touch-auto print:overflow-visible ${className}`}
    >
      {children}
    </div>
  );
};
