import { useState } from 'react';
import { User } from 'lucide-react';

interface TutorAvatarProps {
  src: string;
  name: string;
  sizeClass?: string;
}

export function TutorAvatar({ src, name, sizeClass = 'w-10 h-10' }: TutorAvatarProps) {
  const [hasError, setHasError] = useState(false);

  if (hasError || !src) {
    return (
      <div
        className={`${sizeClass} rounded-full bg-[#EBE1FE] text-[#24114E] flex items-center justify-center shrink-0 border-2 border-white shadow-xs`}
        aria-label={name}
      >
        <User className="w-5 h-5" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={`Ảnh đại diện của ${name}`}
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={`${sizeClass} rounded-full object-cover shrink-0 border-2 border-white shadow-xs`}
    />
  );
}
