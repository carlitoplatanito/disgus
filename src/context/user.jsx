import React, { useEffect, useState, useContext } from 'react';
import { getPublicKey } from 'nostr-tools/pure';
import { SimplePool, finalizeEvent, generateSecretKey, getEventHash } from 'nostr-tools';
import {
  hasStoredPasskeyIdentity,
  unlockPasskeyIdentity,
  registerPasskeyIdentity,
  importPasskeyIdentityFromNsec,
  buildPasskeySignerShim,
  getStoredPasskeyPubkey,
  exportPasskeyIdentityAsNsec,
  bytesToHex,
} from 'nostr-passkey';
import { getPubkey } from '../helpers/nostr';
import { hasNip07 } from '../helpers/nip07';
import { parsePrivateKey, restoreSession } from '../helpers/session';
import { safeStorageGet, safeStorageSet, safeStorageRemove } from '../helpers/storage';
import { RootContext } from './root';

const cacheKey = 'disgusUser';

// Session fields win, so a profile can never replace the pubkey or signer
const addProfile = (pubkey, relays, setUser) => {
    getPubkey(pubkey, relays).then((profile) => {
        setUser((current) => current?.pubkey === pubkey ? { ...profile, ...current } : current);
    });
};

export const UserContext = React.createContext();

export const UserProvider = ({ children }) => {
    const { config } = useContext(RootContext);
    const [user, setUser] = useState(false);
    const [passkeyAvailable, setPasskeyAvailable] = useState(false);
    const [extensionAvailable, setExtensionAvailable] = useState(() => hasNip07());

    useEffect(() => {
        if (hasNip07()) {
            setExtensionAvailable(true);
            return;
        }

        const check = () => {
            if (hasNip07()) {
                setExtensionAvailable(true);
                return true;
            }
            return false;
        };

        const interval = setInterval(() => {
            if (check()) clearInterval(interval);
        }, 250);
        const timeout = setTimeout(() => clearInterval(interval), 3000);
        const onFocus = () => {
            if (check()) clearInterval(interval);
        };

        window.addEventListener('focus', onFocus);
        return () => {
            clearInterval(interval);
            clearTimeout(timeout);
            window.removeEventListener('focus', onFocus);
        };
    }, []);

    useEffect(() => {
        try {
            setPasskeyAvailable(hasStoredPasskeyIdentity());
        } catch {
            setPasskeyAvailable(false);
        }

        const cachedUser = safeStorageGet(cacheKey);
        if (!user && cachedUser) {
            const localUser = restoreSession(cachedUser, getStoredPasskeyPubkey());
            if (localUser) {
                setUser(localUser);
                addProfile(localUser.pubkey, config.relays, setUser);
            } else {
                safeStorageRemove(cacheKey);
            }
        }
    }, [!user]);

    return <UserContext.Provider value={{ user, setUser, passkeyAvailable, setPasskeyAvailable, extensionAvailable }}>{children}</UserContext.Provider>;
}

export const UserConsumer = UserContext.Consumer;

export function useUser() {
    const { config } = useContext(RootContext);
    const { relays } = config;
    const { user, setUser, passkeyAvailable, setPasskeyAvailable, extensionAvailable } = useContext(UserContext);

    const finishSignIn = (_user) => {
        setUser(_user);
        addProfile(_user.pubkey, relays, setUser);
    };

    // Keys behind a signer stay in memory only
    const signInWithSecretKey = (secretKey, extra) => {
        const pubkey = getPublicKey(secretKey);
        safeStorageRemove(cacheKey);
        finishSignIn({ pubkey, signer: buildPasskeySignerShim(secretKey), ...extra });
    };

    const signInExtension = () => {
        if (user || !hasNip07()) return;
        window.nostr.getPublicKey().then((pubkey) => {
            safeStorageSet(cacheKey, JSON.stringify({ pubkey, extension: true }));
            finishSignIn({ pubkey });
        });
    };

    const signInWithKey = () => {
        if (user) return;
        const input = prompt('Enter your private key (nsec or hex). It is kept only until you leave this page:', '');
        if (!input) return;
        try {
            signInWithSecretKey(parsePrivateKey(input));
        } catch {
            alert('Incorrect key.');
        }
    };

    const signInPasskey = async () => {
        if (user) return;

        try {
            let result;
            if (hasStoredPasskeyIdentity()) {
                result = await unlockPasskeyIdentity();
            } else {
                result = await registerPasskeyIdentity();
            }

            signInWithSecretKey(result.secretKey, { passkey: true });
        } catch (err) {
            console.log('Passkey error:', err);
        }
    };

    const importPasskeyFromNsec = async () => {
        if (user) return;

        const nsec = prompt('Enter your nsec (nsec1... or hex private key):', '');
        if (!nsec) return;

        try {
            const result = await importPasskeyIdentityFromNsec(nsec);
            setPasskeyAvailable(true);
            signInWithSecretKey(result.secretKey, { passkey: true });
        } catch (err) {
            alert('Failed to import passkey: ' + err.message);
        }
    };

    const exportPasskeyNsec = async () => {
        if (!user?.passkey) return;

        try {
            const nsec = await exportPasskeyIdentityAsNsec();
            alert('Your nsec: ' + nsec + '\n\nStore this safely!');
        } catch (err) {
            alert('Failed to export nsec: ' + err.message);
        }
    };

    const signInRandom = (_name) => {
        if (user || config?.disable_guest) return;

        if (!relays || relays.length === 0) {
            alert('Could not reach any Nostr relay to create a guest profile. Please try again later.');
            return;
        }

        const name = _name || prompt('What\'s your name?', 'Randy Rando');
        if (!name || name.length <= 0) return;

        const secretKey = generateSecretKey();
        const pubkey = getPublicKey(secretKey);
        const privateKeyHex = bytesToHex(secretKey);
        const randomProfile = { name, about: 'Random Guest' };

        const signedEvent = finalizeEvent({
            kind: 0,
            content: JSON.stringify(randomProfile),
            tags: [['client', 'Disgus']],
            created_at: Math.floor(Date.now() / 1000),
        }, secretKey);

        const pool = new SimplePool();
        let okCount = 0;
        let succeeded = false;
        const pubs = pool.publish(relays, signedEvent);
        pubs.forEach((p) => {
            p.then(() => {
                succeeded = true;
                if (!user) {
                    const userData = {
                        pubkey,
                        privateKey: privateKeyHex,
                        created_at: signedEvent.created_at,
                        ...randomProfile,
                    };
                    safeStorageSet(cacheKey, JSON.stringify(userData));
                    setUser(userData);
                }
                okCount++;
                if (okCount === relays.length) {
                    pool.close(relays);
                }
            }).catch((err) => {
                console.log(err);
                okCount++;
                if (okCount === relays.length) {
                    pool.close(relays);
                    if (!succeeded) {
                        alert('Could not reach any Nostr relay to create a guest profile. Please try again later.');
                    }
                }
            });
        });
    };

    const signOut = () => {
        if (user?.signer) {
            user.signer.destroy();
        }
        safeStorageRemove(cacheKey);
        setUser(false);
    };

    return {
        user,
        extensionAvailable,
        signInExtension,
        signInWithKey,
        signInPasskey,
        importPasskeyFromNsec,
        exportPasskeyNsec,
        signInRandom,
        signOut,
        passkeyAvailable,
    };
}