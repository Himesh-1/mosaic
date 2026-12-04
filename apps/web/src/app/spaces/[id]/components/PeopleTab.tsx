import React, { useState, useMemo } from 'react';
import { Search, ShieldCheck, ShieldAlert } from 'lucide-react';
import type { MemberProfile, InviteResponse } from '@mosaic/contracts';
import { Button } from '../../../../components/Button';
import { MemberList } from './people/MemberList';
import { ModeratorDashboardModal } from '../../../../components/moderation/ModeratorDashboardModal';

interface PeopleTabProps {
  spaceId?: string;
  members: MemberProfile[];
  invites?: InviteResponse[];
  currentUserId?: string;
  isHost: boolean;
  onInitiateTransfer?: (member: MemberProfile) => void;
  onRemoveMember?: (memberId: string) => void;
  onOpenInviteModal?: () => void;
  onRevokeInvite?: (inviteId: string) => void;
  onOpenDoorCheckIn?: () => void;
}

export const PeopleTab: React.FC<PeopleTabProps> = ({
  spaceId,
  members,
  invites = [],
  currentUserId,
  isHost,
  onInitiateTransfer,
  onRemoveMember,
  onOpenInviteModal,
  onRevokeInvite,
  onOpenDoorCheckIn,
}) => {
  const [skillFilter, setSkillFilter] = useState('');
  const [isModModalOpen, setIsModModalOpen] = useState(false);
  const onlineCount = members.filter((m) => m.presence_status === 'online').length;

  const filteredMembers = useMemo(() => {
    if (!skillFilter.trim()) return members;
    const query = skillFilter.trim().toLowerCase();
    return members.filter((m) => {
      const skills = m.skills || [];
      const interests = m.interests || [];
      const name = (m.display_name || '').toLowerCase();
      const roleTag = (m.role_tag || '').toLowerCase();
      const username = (m.username || '').toLowerCase();
      return (
        name.includes(query) ||
        username.includes(query) ||
        roleTag.includes(query) ||
        skills.some((s: string) => String(s).toLowerCase().includes(query)) ||
        interests.some((i: string) => String(i).toLowerCase().includes(query))
      );
    });
  }, [members, skillFilter]);

  return (
    <div className="people-tab-content">
      <div className="people-tab-header">
        <div>
          <h2 className="people-tab-title">Space Members</h2>
          <p className="people-tab-subtitle">
            {filteredMembers.length} {filteredMembers.length === 1 ? 'person' : 'people'} ({onlineCount} currently online)
            {skillFilter && ` • filtered from ${members.length}`}
          </p>
        </div>
        {isHost && (
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            {spaceId && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setIsModModalOpen(true)}
                aria-label="Open Moderator Dashboard"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  borderColor: "rgba(239, 68, 68, 0.4)",
                  color: "#EF4444",
                }}
              >
                <ShieldAlert size={16} color="#EF4444" />
                <span>Mod Dashboard</span>
              </Button>
            )}
            {onOpenDoorCheckIn && (
              <Button
                variant="secondary"
                size="sm"
                onClick={onOpenDoorCheckIn}
                aria-label="Open Door Gate Check-In"
              >
                <ShieldCheck size={16} />
                <span>Door Check-In</span>
              </Button>
            )}
            {onOpenInviteModal && (
              <Button
                variant="primary"
                size="sm"
                onClick={onOpenInviteModal}
                aria-label="Invite new members"
              >
                + Invite People
              </Button>
            )}
          </div>
        )}
      </div>

      <div
        className="people-skill-search"
        style={{
          margin: "12px 0 16px 0",
          display: "flex",
          gap: "8px",
          alignItems: "center",
        }}
      >
        <div style={{ position: "relative", flex: 1 }}>
          <Search
            size={16}
            style={{
              position: "absolute",
              left: "12px",
              top: "50%",
              transform: "translateY(-50%)",
              color: "var(--mosaic-color-text-tertiary)",
              pointerEvents: "none",
            }}
          />
          <input
            type="text"
            placeholder="Filter by skill, e.g. React, Python, UI/UX"
            value={skillFilter}
            onChange={(e) => setSkillFilter(e.target.value)}
            style={{
              width: "100%",
              padding: "8px 12px 8px 36px",
              borderRadius: "8px",
              border: "1px solid var(--mosaic-color-border-subtle)",
              background: "var(--mosaic-color-surface)",
              color: "var(--mosaic-color-text-primary)",
              fontSize: "0.9rem",
            }}
            aria-label="Filter by skill"
          />
        </div>
        {skillFilter && (
          <Button variant="ghost" size="sm" onClick={() => setSkillFilter("")}>
            Clear
          </Button>
        )}
      </div>

      <MemberList
        members={filteredMembers}
        currentUserId={currentUserId}
        isHost={isHost}
        onInitiateTransfer={onInitiateTransfer}
        onRemoveMember={onRemoveMember}
      />

      {isHost && invites.length > 0 && (
        <div className="invites-section">
          <h3 className="invites-section-title">Active Invite Links</h3>
          <div className="invites-list">
            {invites.map((invite) => {
              const isExpired = invite.expires_at && new Date(invite.expires_at) < new Date();
              return (
                <div key={invite.id} className="invite-item">
                  <div className="invite-item-info">
                    <span className="invite-item-code">{invite.token || invite.id.slice(0, 8)}</span>
                    <span className="invite-item-meta">
                      Uses: {invite.uses_count}
                      {invite.max_uses ? ` / ${invite.max_uses}` : ''} •{' '}
                      {isExpired ? (
                        <span className="text-danger">Expired</span>
                      ) : invite.expires_at ? (
                        `Expires ${new Date(invite.expires_at).toLocaleDateString()}`
                      ) : (
                        'Never expires'
                      )}
                    </span>
                  </div>
                  {onRevokeInvite && !isExpired && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => onRevokeInvite(invite.id)}
                      style={{ color: "var(--mosaic-color-status-danger)", padding: "2px 8px", minHeight: "28px" }}
                    >
                      Revoke
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {spaceId && (
        <ModeratorDashboardModal
          isOpen={isModModalOpen}
          onClose={() => setIsModModalOpen(false)}
          spaceId={spaceId}
          members={members}
          currentUserId={currentUserId}
        />
      )}
    </div>
  );
};
