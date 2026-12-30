import { useEffect, useState, memo, useMemo } from 'react';
import { neventEncode, npubEncode } from 'nostr-tools/nip19';
import { formatDate, getDisplayName, getParentEventId, nostrUri, sanitizeUrl } from "../helpers/utils";
import { getPubkey } from '../helpers/nostr';
import { verifyNip05 } from '../helpers/nip05';
import { CheckBadgeIcon, ShieldExclamationIcon, ArrowUturnDownIcon, MinusIcon, EllipsisHorizontalIcon } from '@heroicons/react/24/solid';
import { ClockIcon, HandThumbUpIcon, HandThumbDownIcon } from '@heroicons/react/24/outline';
import { useRoot } from '../context/root';
import { getContrastingTextColor } from '../helpers/theme';

// Memoized Comment component to avoid redundant re-renders when parent components update.
function Comment({ comment }) {
    const { id, pubkey, content, tags, created_at } = comment;
    const { config, rootEvent } = useRoot();
    const [ author, setAuthor ] = useState(false);
    const [ verified, setVerified ] = useState(false);
    const nip05 = typeof author.nip05 === 'string' ? author.nip05.replace(/^_@/, '@') : '';
    const createdDate = new Date(created_at * 1000);
    const avatarBg = `#${pubkey.substr(0, 6)}`;

    useEffect(() => {
        let isMounted = true;
        if (pubkey && config?.relays) {
            getPubkey(pubkey, config.relays).then((_user) => {
                if (isMounted && _user) {
                    setAuthor(_user);
                }
            });
        }
        return () => {
            isMounted = false;
        };
    }, [pubkey, config?.relays]);

    useEffect(() => {
        let isMounted = true;
        verifyNip05(pubkey, author.nip05).then((result) => {
            if (isMounted) setVerified(result);
        });
        return () => {
            isMounted = false;
        };
    }, [pubkey, author.nip05]);

    // Derive parent event ID synchronously to eliminate extra render cycle on mount and avoid redundant state updates
    const parentEvent = useMemo(() => {
        const parentId = getParentEventId(tags);
        return parentId || (rootEvent ? rootEvent.id : null);
    }, [tags, rootEvent]);

    return (
        <div part="comment" className="p-2 mx-auto">
            <div className={`flex items-start justify-between ${parentEvent !== rootEvent?.id ? 'ml-14 sm:ml-20' : ''}`}>
                <figure className="w-12 sm:w-16 avatar mr-4 flex-basis" style={{flexGrow: 0, flexShrink: 0}}>
                    {author && sanitizeUrl(author.picture)
                        ? <img className="object-cover rounded-full w-12 h-12 sm:w-16 sm:h-16 disgus-avatar-ring-lg" src={sanitizeUrl(author.picture)} style={{backgroundColor: avatarBg, lineHeight: 0}} />
                        : <div className="flex items-center justify-center w-12 h-12 sm:w-16 sm:h-16 disgus-avatar-ring-lg rounded-full uppercase" style={{backgroundColor: avatarBg, color: getContrastingTextColor(avatarBg), lineHeight: 0}}><span className="text-[1.5em]">{pubkey.substr(0,2)}</span></div>
                    }
                </figure>
                <div className="flex-grow flex-shrink overflow-hidden">
                    <div className="flex items-start justify-between">
                        <div className="flex-shrink flex-grow overflow-hidden">
                            <a href={nostrUri(npubEncode, pubkey)} title={pubkey} className="text-[1.125em] block truncate">
                                {parentEvent !== rootEvent?.id ? <ArrowUturnDownIcon className="inline w-4 h-4 -mt-1 mr-1 rotate-180" /> : ''}
                                <b>{getDisplayName(author, pubkey)}</b>
                                { verified
                                    ? <abbr title={nip05}><CheckBadgeIcon className="disgus-verified -mt-1 mx-1 w-4 h-4 inline-block" /></abbr>
                                    : <abbr className="opacity-70" title={nip05 ? `Unverified: ${nip05}` : `Rando ${pubkey}`}><ShieldExclamationIcon className="-mt-1 mx-1 w-4 h-4 inline-block" /></abbr>
                                }
                            </a>
                            <a href={nostrUri(neventEncode, { id })} title={id} className="text-[0.75em] block whitespace-nowrap truncate disgus-muted">
                                <time dateTime={isNaN(createdDate) ? undefined : createdDate.toISOString()}><ClockIcon className="w-3 h-3 inline" /> {formatDate(createdDate)}</time>
                            </a>
                        </div>
                        <div className="flex-basis ml-2 text-right">
                            <MinusIcon className="w-6 h-6 hidden inline-block" />
                            <EllipsisHorizontalIcon className="w-6 h-6 inline-block" />
                        </div>
                    </div>
                    <div className="mt-2">
                        <p>{content}</p>
                    </div>
                    <div className="mt-2 hidden">
                        <button className="mr-2"><HandThumbUpIcon className="-mt-1 mr-1 w-5 h-5 inline-block" /><span>0</span></button>
                        <button className="mr-2"><HandThumbDownIcon className="-mt-1 mr-1 w-5 h-5  inline-block" /><span>0</span></button>
                        <span className="mx-2 hidden">&middot;</span>
                        <button className="mr-2 hidden">Reply</button>
                    </div>
                    <hr className="disgus-divider mt-2 mb-4" />
                </div>
            </div>
        </div>
    );
}

export default memo(Comment);
