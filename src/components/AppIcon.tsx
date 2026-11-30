import React from 'react';
import {
  Youtube,
  Gamepad2,
  Share2,
  GraduationCap,
  BookOpen,
  Box,
  MessageCircle,
  Tv,
  Globe,
  Smartphone,
  Shield,
  Clock,
  MapPin,
  Sparkles,
} from 'lucide-react';

interface AppIconProps {
  name: string;
  className?: string;
}

export const AppIcon: React.FC<AppIconProps> = ({ name, className = 'w-5 h-5' }) => {
  switch (name.toLowerCase()) {
    case 'youtube':
      return <Youtube className={className} />;
    case 'gamepad2':
      return <Gamepad2 className={className} />;
    case 'share2':
      return <Share2 className={className} />;
    case 'graduationcap':
      return <GraduationCap className={className} />;
    case 'bookopen':
      return <BookOpen className={className} />;
    case 'box':
      return <Box className={className} />;
    case 'messagecircle':
      return <MessageCircle className={className} />;
    case 'tv':
      return <Tv className={className} />;
    case 'globe':
      return <Globe className={className} />;
    case 'clock':
      return <Clock className={className} />;
    case 'shield':
      return <Shield className={className} />;
    case 'mappin':
      return <MapPin className={className} />;
    case 'sparkles':
      return <Sparkles className={className} />;
    default:
      return <Smartphone className={className} />;
  }
};
