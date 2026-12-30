import { useState, useRef } from 'react';
import { neventEncode } from 'nostr-tools/nip19';
import { postComment } from '../helpers/nostr';
import { nostrUri } from '../helpers/utils';
import { EllipsisHorizontalCircleIcon, PencilSquareIcon, ArrowPathIcon } from '@heroicons/react/24/outline';
import { useUser } from '../context/user';
import { useRoot } from '../context/root';
import Button from './Button';

export default function CommentForm() {
    const { config, rootEvent, createRoot, refreshComments } = useRoot();
    const { pubkey, relays } = config;
    const [ comment, setComment ] = useState('');
    const [ focused, setFocused ] = useState(false);
    const [ submitting, setSubmitting ] = useState(false);
    const { user, signInExtension, signInRandom } = useUser();
    const focusTimer = useRef();
    
    const createComment = async (rootEventId) => {
        const tags = [['e', rootEventId, relays[0], 'root']];
        if (pubkey) {
            tags.push(['p', pubkey]);
        }
        tags.push(['client', 'Disgus']);

        if (comment.trim().length > 0) {
            try {
                await postComment({
                    pubkey: user.pubkey,
                    content: comment,
                    tags
                }, user, relays);
                setComment('');
                refreshComments();
            } finally {
                setSubmitting(false);
            }
        } else {
            setSubmitting(false);
        }
    }

    return (
        <>
        <form part="form" className="disgus-form relative appearance-none" aria-disabled={!user} 
        onSubmit={async (e) => {
                e.preventDefault();
                if (submitting || comment.trim().length === 0) return;
                setSubmitting(true);
                try {
                    if (rootEvent) {
                        await createComment(rootEvent.id);
                    } else {
                        const _event = await createRoot();
                        await createComment(_event.id);
                    }
                } catch (err) {
                    setSubmitting(false);
                }
        }}
        onFocus={(e) => {
            clearTimeout(focusTimer.current);
            setFocused(true);
        }}
        onBlur={(e) => {
            focusTimer.current = setTimeout(() => setFocused(false), 100);
        }}
        >
            <textarea
                part="textarea"
                className="disgus-textarea w-full p-2 m-0"
                id="comment"
                aria-label="Add a comment"
                placeholder="Join the discussion..."
                value={comment}
                rows={3}
                onChange={(e) => {
                    setComment(e.target.value);
                }}
            />
            {(focused || comment.length > 0) && 
            <div part="toolbar" className="disgus-toolbar m-0 px-2 py-1.5 flex flex-wrap items-center justify-between gap-2">
                {rootEvent
                    ? <a className="block min-w-0 flex-1 whitespace-nowrap truncate rounded disgus-focusable text-[0.875em] disgus-muted" aria-label={`In reply to Nostr event ${rootEvent.id}`} rel="nostr:event" href={nostrUri(neventEncode, { id: rootEvent.id })} title={`re: ${rootEvent.id}`}><PencilSquareIcon  className="inline-block" width={18} /> {rootEvent.id}</a>
                    : <EllipsisHorizontalCircleIcon width={18} />
                }
                {user ? (
                <Button
                    type="submit"
                    variant="primary"
                    className="ml-auto shrink-0"
                    disabled={submitting || comment.trim().length === 0}
                    aria-busy={submitting}
                >
                    {submitting ? (
                        <span className="inline-flex items-center">
                            <ArrowPathIcon className="animate-spin -ml-1 mr-2 h-4 w-4 inline-block" aria-hidden="true" />
                            Posting...
                        </span>
                    ) : (
                        'Comment'
                    )}
                </Button>
                ) : (
                <div className="whitespace-nowrap shrink-0 ml-auto">
                    <Button type="button" variant="primary" className={config?.disable_guest ? "" : "mr-2"} key="plugin" onClick={(e) => { e.preventDefault(); signInExtension(); }}>
                        Sign In
                    </Button>
                    {!config?.disable_guest && (
                    <Button type="button" variant="primary" key="random" onClick={(e) => { e.preventDefault(); signInRandom(); }}>
                        Random Guest
                    </Button>
                    )}
                </div>
                )}
            </div>}
        </form>
        </>
    );
}