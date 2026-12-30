import { Fragment } from 'react';
import { classNames, getDisplayName, sanitizeUrl } from "../helpers/utils";
import { Menu, Transition } from '@headlessui/react';
import { useUser } from '../context/user';
import { useRoot } from '../context/root';
import { ChevronDownIcon } from '@heroicons/react/24/solid';
import { getContrastingTextColor } from '../helpers/theme';

export default function UserForm() {
    const { comments, config } = useRoot();
    const {
        user, extensionAvailable,
        signInExtension, signInWithKey, signInPasskey,
        importPasskeyFromNsec, exportPasskeyNsec,
        signInRandom, signOut, passkeyAvailable,
    } = useUser();

    const fallbackBg = user?.pubkey ? `#${user.pubkey.substr(0, 6)}` : null;

    return (
        <div part="header" className="flex items-center justify-between gap-2 mb-2">
            <div className="min-w-0 whitespace-nowrap truncate">
                <b>{Array.isArray(comments) ? comments.length : 0} Comments</b>
            </div>
            <Menu as="div" className="relative block text-right">
                <div>
                    <Menu.Button className="disgus-menu-trigger disgus-focusable inline-flex items-center justify-center px-3 py-1.5">
                        <figure className="avatar placeholder mr-2">
                        {user && sanitizeUrl(user.picture)
                            ? <img className="object-cover rounded-full w-6 h-6 disgus-avatar-ring" src={sanitizeUrl(user.picture)} style={{backgroundColor: fallbackBg, lineHeight: 0}} />
                            : user?.pubkey
                                ? <div className="flex items-center justify-center w-6 h-6 disgus-avatar-ring rounded-full uppercase" style={{backgroundColor: fallbackBg, color: getContrastingTextColor(fallbackBg), lineHeight: 0}}><span className="text-[0.875em]">{user.pubkey.substr(0,2)}</span></div>
                                : <div className="flex items-center justify-center w-6 h-6 disgus-avatar-placeholder disgus-avatar-ring rounded-full uppercase" style={{lineHeight: 0}}><span className="text-[0.875em]">?</span></div>
                        }
                        </figure>
                        {user ? <b className="inline-block whitespace-nowrap w-auto max-w-[140px] sm:max-w-[250px] truncate">{getDisplayName(user, user.pubkey)}</b> : <b>Login</b>}
                        <ChevronDownIcon className="-mr-1 ml-1 w-4" aria-hidden="true" />
                    </Menu.Button>
                </div>
                <Transition
                    as={Fragment}
                    enter="transition ease-out duration-100"
                    enterFrom="transform opacity-0 scale-95"
                    enterTo="transform opacity-100 scale-100"
                    leave="transition ease-in duration-75"
                    leaveFrom="transform opacity-100 scale-100"
                    leaveTo="transform opacity-0 scale-95"
                >
                    <Menu.Items part="menu" className="disgus-menu absolute right-0 z-10 mt-2 w-56 origin-top-right focus:outline-none">
                    {user ? (
                    <div className="py-1">
                        {user.passkey && (
                        <Menu.Item>
                            {({ active }) => (
                            <button
                                type="button"
                                onClick={() => exportPasskeyNsec()}
                                className={classNames(
                                    active ? 'disgus-menu-item-active' : '',
                                    'disgus-menu-item block w-full text-left px-4 py-2 text-[0.875em]'
                                )}
                            >
                                Export nsec from Passkey
                            </button>
                            )}
                        </Menu.Item>
                        )}
                        <Menu.Item>
                        {({ active }) => (
                            <button
                            type="button"
                            onClick={() => signOut()}
                            className={classNames(
                                active ? 'disgus-menu-item-active' : '',
                                'disgus-menu-item block w-full text-left px-4 py-2 text-[0.875em]'
                            )}
                            >
                            Sign Out
                            </button>
                        )}
                        </Menu.Item>
                    </div>
                    ) : (
                    <div className="py-1">
                        <Menu.Item>
                        {({ active }) => (
                            <button
                            type="button"
                            onClick={() => signInPasskey()}
                            className={classNames(
                                active ? 'disgus-menu-item-active' : '',
                                'disgus-menu-item block w-full text-left px-4 py-2 text-[0.875em]'
                            )}
                            >
                            {passkeyAvailable ? 'Sign In with Passkey' : 'Register Passkey'}
                            </button>
                        )}
                        </Menu.Item>
                        <Menu.Item>
                        {({ active }) => (
                            <button
                            type="button"
                            onClick={() => importPasskeyFromNsec()}
                            className={classNames(
                                active ? 'disgus-menu-item-active' : '',
                                'disgus-menu-item block w-full text-left px-4 py-2 text-[0.875em]'
                            )}
                            >
                            Import nsec → Passkey
                            </button>
                        )}
                        </Menu.Item>
                        <Menu.Item disabled>
                        {() => (
                            <div className="border-t disgus-divider my-1" />
                        )}
                        </Menu.Item>
                        <Menu.Item disabled={!extensionAvailable}>
                        {({ active, disabled }) => (
                            <button
                            type="button"
                            disabled={disabled}
                            aria-disabled={disabled}
                            title={extensionAvailable ? undefined : 'No NIP-07 browser extension detected'}
                            onClick={() => signInExtension()}
                            className={classNames(
                                active && !disabled ? 'disgus-menu-item-active' : '',
                                'disgus-menu-item block w-full text-left px-4 py-2 text-[0.875em] disabled:opacity-50 disabled:cursor-not-allowed'
                            )}
                            >
                            {extensionAvailable ? 'Extension (NIP-07)' : 'Extension (NIP-07) – not detected'}
                            </button>
                        )}
                        </Menu.Item>
                        <Menu.Item>
                        {({ active }) => (
                            <button
                            type="button"
                            onClick={() => signInWithKey()}
                            className={classNames(
                                active ? 'disgus-menu-item-active' : '',
                                'disgus-menu-item block w-full text-left px-4 py-2 text-[0.875em]'
                            )}
                            >
                            Private Key (this page only)
                            </button>
                        )}
                        </Menu.Item>
                        {!config?.disable_guest && (
                        <Menu.Item>
                        {({ active }) => (
                            <button
                            type="button"
                            onClick={() => signInRandom()}
                            className={classNames(
                                active ? 'disgus-menu-item-active' : '',
                                'disgus-menu-item block w-full text-left px-4 py-2 text-[0.875em]'
                            )}
                            >
                            Random Guest
                            </button>
                        )}
                        </Menu.Item>
                        )}
                    </div>
                    )}
                    </Menu.Items>
                </Transition>
            </Menu>
        </div>
    )
}
