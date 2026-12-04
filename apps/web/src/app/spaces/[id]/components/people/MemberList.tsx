import React from 'react';
import type { MemberProfile } from '@mosaic/contracts';
import { MemberCard } from './MemberCard';

interface MemberListProps {
  members: MemberProfile[];
  currentUserId?: string;
  isHost: boolean;
  onInitiateTransfer?: (member: MemberProfile) => void;
  onRemoveMember?: (memberId: string) => void;
}

export const MemberList: React.FC<MemberListProps> = ({
  members,
  currentUserId,
  isHost,
  onInitiateTransfer,
  onRemoveMember,
}) => {
  // Sort: Current user first, then online, then away, then offline, then alphabetical
  const sortedMembers = [...members].sort((a, b) => {
    if (a.user_id === currentUserId) return -1;
    if (b.user_id === currentUserId) return 1;

    const statusWeight: Record<string, number> = {
      online: 3,
      away: 2,
      offline: 1,
    };
    const aWeight = statusWeight[a.presence_status || 'offline'] || 1;
    const bWeight = statusWeight[b.presence_status || 'offline'] || 1;
    if (aWeight !== bWeight) return bWeight - aWeight;

    const aName = a.display_name || '';
    const bName = b.display_name || '';
    return aName.localeCompare(bName);
  });

  if (sortedMembers.length === 0) {
    return (
      <div className="empty-state">
        <p>No members found in this Space.</p>
      </div>
    );
  }

  return (
    <div className="member-list" role="list" aria-label="Space members">
      {sortedMembers.map((member) => (
        <MemberCard
          key={member.user_id}
          member={member}
          currentUserId={currentUserId}
          isHost={isHost}
          onInitiateTransfer={onInitiateTransfer}
          onRemoveMember={onRemoveMember}
        />
      ))}
    </div>
  );
};
