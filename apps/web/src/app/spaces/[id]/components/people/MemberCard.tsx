import React from 'react';
import type { MemberProfile } from '@mosaic/contracts';
import { Button } from '../../../../../components/Button';
import { Avatar } from '../../../../../components/Avatar';
import { useToast } from '../../../../../context/ToastContext';

interface MemberCardProps {
  member: MemberProfile;
  currentUserId?: string;
  isHost: boolean;
  onInitiateTransfer?: (member: MemberProfile) => void;
  onRemoveMember?: (memberId: string) => void;
}

export const MemberCard: React.FC<MemberCardProps> = ({
  member,
  currentUserId,
  isHost,
  onInitiateTransfer,
  onRemoveMember,
}) => {
  const isSelf = member.user_id === currentUserId;
  const isMemberHost = member.role === 'host';
  const isGuest = member.is_guest;
  const displayName = member.display_name || 'Member';
  const { confirm } = useToast();

  const handleRemove = async () => {
    if (!onRemoveMember) return;
    const ok = await confirm({
      title: "Remove Member",
      message: `Are you sure you want to remove ${displayName} from this Space? They will immediately lose access to shared media and chat.`,
      confirmLabel: "Remove Member",
      danger: true,
    });
    if (ok) {
      onRemoveMember(member.user_id);
    }
  };

  const status = member.presence_status || 'offline';
  const statusLabels: Record<string, string> = {
    online: 'Online',
    away: 'Away',
    offline: 'Offline',
  };

  return (
    <div className="member-card" data-member-id={member.user_id}>
      <div className="member-card-avatar-wrap">
        <Avatar name={displayName} size="md" />
        <span
          className={`presence-dot presence-dot-${status}`}
          title={statusLabels[status] || 'Offline'}
          aria-label={statusLabels[status] || 'Offline'}
        />
      </div>

      <div className="member-card-info">
        <div className="member-card-name-row">
          <span className="member-card-name">{displayName}</span>
          {member.role_tag && (
            <span
              className="member-badge"
              style={{
                backgroundColor: "var(--mosaic-color-brand-subtle)",
                color: "var(--mosaic-color-brand-strong)",
                fontWeight: 600,
                border: "1px solid var(--mosaic-color-border-subtle)",
              }}
            >
              {member.role_tag}
            </span>
          )}
          {isSelf && <span className="member-badge member-badge-self">You</span>}
          {isMemberHost && <span className="member-badge member-badge-host">Host</span>}
          {isGuest && <span className="member-badge member-badge-guest">Guest</span>}
        </div>
        <div className="member-card-subtext">
          <span className="member-card-status-text">{statusLabels[status] || 'Offline'}</span>
          {member.username && (
            <span style={{ color: "var(--mosaic-color-text-tertiary)", marginLeft: "6px", fontSize: "0.8rem" }}>
              @{member.username}
            </span>
          )}
        </div>
        {member.skills && member.skills.length > 0 && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: "4px", marginTop: "6px" }}>
            {member.skills.map((skill: string) => (
              <span
                key={skill}
                style={{
                  fontSize: "0.725rem",
                  padding: "1px 6px",
                  borderRadius: "4px",
                  background: "var(--mosaic-color-brand-subtle, rgba(36,106,90,0.08))",
                  border: "1px solid var(--mosaic-color-border-subtle)",
                  color: "var(--mosaic-color-brand-strong)",
                  fontWeight: 500,
                }}
              >
                {skill}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="member-card-actions">
        {!isSelf && onInitiateTransfer && (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onInitiateTransfer(member)}
            title="Send file directly via WebRTC"
            aria-label={`Send file directly to ${displayName}`}
          >
            Direct Transfer
          </Button>
        )}
        {isHost && !isSelf && !isMemberHost && onRemoveMember && (
          <Button
            variant="ghost"
            size="sm"
            onClick={handleRemove}
            title="Remove from Space"
            aria-label={`Remove ${displayName} from Space`}
            style={{ color: "var(--mosaic-color-status-danger)" }}
          >
            Remove
          </Button>
        )}
      </div>
    </div>
  );
};
