import { useState } from 'react';
import { classNames } from '../helpers/utils';


export default function Button({ children, Component = 'button', variant, className, part = 'button', ...props }) {

    let classes = ['disgus-btn', 'disgus-focusable', 'disabled:opacity-50', 'disabled:cursor-not-allowed'];

    switch (variant) {
        case 'primary':
            classes.push('disgus-btn-primary', 'py-2', 'px-4', 'whitespace-nowrap', 'font-bold');
            break;
        case 'secondary':
            classes.push('disgus-btn-secondary', 'py-1', 'px-2');
            break;
        default:
            break;
    }

    if (className) {
        classes.push(className);
    }

    return <Component part={part} className={classes.join(' ')} {...props}>{children}</Component>
    
}