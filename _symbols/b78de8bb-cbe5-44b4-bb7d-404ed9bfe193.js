// New Block - Updated September 3, 2025
function noop() { }
function run(fn) {
    return fn();
}
function blank_object() {
    return Object.create(null);
}
function run_all(fns) {
    fns.forEach(run);
}
function is_function(thing) {
    return typeof thing === 'function';
}
function safe_not_equal(a, b) {
    return a != a ? b == b : a !== b || ((a && typeof a === 'object') || typeof a === 'function');
}
function is_empty(obj) {
    return Object.keys(obj).length === 0;
}

// Track which nodes are claimed during hydration. Unclaimed nodes can then be removed from the DOM
// at the end of hydration without touching the remaining nodes.
let is_hydrating = false;
function start_hydrating() {
    is_hydrating = true;
}
function end_hydrating() {
    is_hydrating = false;
}
function upper_bound(low, high, key, value) {
    // Return first index of value larger than input value in the range [low, high)
    while (low < high) {
        const mid = low + ((high - low) >> 1);
        if (key(mid) <= value) {
            low = mid + 1;
        }
        else {
            high = mid;
        }
    }
    return low;
}
function init_hydrate(target) {
    if (target.hydrate_init)
        return;
    target.hydrate_init = true;
    // We know that all children have claim_order values since the unclaimed have been detached if target is not <head>
    let children = target.childNodes;
    // If target is <head>, there may be children without claim_order
    if (target.nodeName === 'HEAD') {
        const myChildren = [];
        for (let i = 0; i < children.length; i++) {
            const node = children[i];
            if (node.claim_order !== undefined) {
                myChildren.push(node);
            }
        }
        children = myChildren;
    }
    /*
    * Reorder claimed children optimally.
    * We can reorder claimed children optimally by finding the longest subsequence of
    * nodes that are already claimed in order and only moving the rest. The longest
    * subsequence of nodes that are claimed in order can be found by
    * computing the longest increasing subsequence of .claim_order values.
    *
    * This algorithm is optimal in generating the least amount of reorder operations
    * possible.
    *
    * Proof:
    * We know that, given a set of reordering operations, the nodes that do not move
    * always form an increasing subsequence, since they do not move among each other
    * meaning that they must be already ordered among each other. Thus, the maximal
    * set of nodes that do not move form a longest increasing subsequence.
    */
    // Compute longest increasing subsequence
    // m: subsequence length j => index k of smallest value that ends an increasing subsequence of length j
    const m = new Int32Array(children.length + 1);
    // Predecessor indices + 1
    const p = new Int32Array(children.length);
    m[0] = -1;
    let longest = 0;
    for (let i = 0; i < children.length; i++) {
        const current = children[i].claim_order;
        // Find the largest subsequence length such that it ends in a value less than our current value
        // upper_bound returns first greater value, so we subtract one
        // with fast path for when we are on the current longest subsequence
        const seqLen = ((longest > 0 && children[m[longest]].claim_order <= current) ? longest + 1 : upper_bound(1, longest, idx => children[m[idx]].claim_order, current)) - 1;
        p[i] = m[seqLen] + 1;
        const newLen = seqLen + 1;
        // We can guarantee that current is the smallest value. Otherwise, we would have generated a longer sequence.
        m[newLen] = i;
        longest = Math.max(newLen, longest);
    }
    // The longest increasing subsequence of nodes (initially reversed)
    const lis = [];
    // The rest of the nodes, nodes that will be moved
    const toMove = [];
    let last = children.length - 1;
    for (let cur = m[longest] + 1; cur != 0; cur = p[cur - 1]) {
        lis.push(children[cur - 1]);
        for (; last >= cur; last--) {
            toMove.push(children[last]);
        }
        last--;
    }
    for (; last >= 0; last--) {
        toMove.push(children[last]);
    }
    lis.reverse();
    // We sort the nodes being moved to guarantee that their insertion order matches the claim order
    toMove.sort((a, b) => a.claim_order - b.claim_order);
    // Finally, we move the nodes
    for (let i = 0, j = 0; i < toMove.length; i++) {
        while (j < lis.length && toMove[i].claim_order >= lis[j].claim_order) {
            j++;
        }
        const anchor = j < lis.length ? lis[j] : null;
        target.insertBefore(toMove[i], anchor);
    }
}
function append_hydration(target, node) {
    if (is_hydrating) {
        init_hydrate(target);
        if ((target.actual_end_child === undefined) || ((target.actual_end_child !== null) && (target.actual_end_child.parentNode !== target))) {
            target.actual_end_child = target.firstChild;
        }
        // Skip nodes of undefined ordering
        while ((target.actual_end_child !== null) && (target.actual_end_child.claim_order === undefined)) {
            target.actual_end_child = target.actual_end_child.nextSibling;
        }
        if (node !== target.actual_end_child) {
            // We only insert if the ordering of this node should be modified or the parent node is not target
            if (node.claim_order !== undefined || node.parentNode !== target) {
                target.insertBefore(node, target.actual_end_child);
            }
        }
        else {
            target.actual_end_child = node.nextSibling;
        }
    }
    else if (node.parentNode !== target || node.nextSibling !== null) {
        target.appendChild(node);
    }
}
function insert_hydration(target, node, anchor) {
    if (is_hydrating && !anchor) {
        append_hydration(target, node);
    }
    else if (node.parentNode !== target || node.nextSibling != anchor) {
        target.insertBefore(node, anchor || null);
    }
}
function detach(node) {
    if (node.parentNode) {
        node.parentNode.removeChild(node);
    }
}
function destroy_each(iterations, detaching) {
    for (let i = 0; i < iterations.length; i += 1) {
        if (iterations[i])
            iterations[i].d(detaching);
    }
}
function element(name) {
    return document.createElement(name);
}
function text(data) {
    return document.createTextNode(data);
}
function space() {
    return text(' ');
}
function listen(node, event, handler, options) {
    node.addEventListener(event, handler, options);
    return () => node.removeEventListener(event, handler, options);
}
function attr(node, attribute, value) {
    if (value == null)
        node.removeAttribute(attribute);
    else if (node.getAttribute(attribute) !== value)
        node.setAttribute(attribute, value);
}
function to_number(value) {
    return value === '' ? null : +value;
}
function children(element) {
    return Array.from(element.childNodes);
}
function init_claim_info(nodes) {
    if (nodes.claim_info === undefined) {
        nodes.claim_info = { last_index: 0, total_claimed: 0 };
    }
}
function claim_node(nodes, predicate, processNode, createNode, dontUpdateLastIndex = false) {
    // Try to find nodes in an order such that we lengthen the longest increasing subsequence
    init_claim_info(nodes);
    const resultNode = (() => {
        // We first try to find an element after the previous one
        for (let i = nodes.claim_info.last_index; i < nodes.length; i++) {
            const node = nodes[i];
            if (predicate(node)) {
                const replacement = processNode(node);
                if (replacement === undefined) {
                    nodes.splice(i, 1);
                }
                else {
                    nodes[i] = replacement;
                }
                if (!dontUpdateLastIndex) {
                    nodes.claim_info.last_index = i;
                }
                return node;
            }
        }
        // Otherwise, we try to find one before
        // We iterate in reverse so that we don't go too far back
        for (let i = nodes.claim_info.last_index - 1; i >= 0; i--) {
            const node = nodes[i];
            if (predicate(node)) {
                const replacement = processNode(node);
                if (replacement === undefined) {
                    nodes.splice(i, 1);
                }
                else {
                    nodes[i] = replacement;
                }
                if (!dontUpdateLastIndex) {
                    nodes.claim_info.last_index = i;
                }
                else if (replacement === undefined) {
                    // Since we spliced before the last_index, we decrease it
                    nodes.claim_info.last_index--;
                }
                return node;
            }
        }
        // If we can't find any matching node, we create a new one
        return createNode();
    })();
    resultNode.claim_order = nodes.claim_info.total_claimed;
    nodes.claim_info.total_claimed += 1;
    return resultNode;
}
function claim_element_base(nodes, name, attributes, create_element) {
    return claim_node(nodes, (node) => node.nodeName === name, (node) => {
        const remove = [];
        for (let j = 0; j < node.attributes.length; j++) {
            const attribute = node.attributes[j];
            if (!attributes[attribute.name]) {
                remove.push(attribute.name);
            }
        }
        remove.forEach(v => node.removeAttribute(v));
        return undefined;
    }, () => create_element(name));
}
function claim_element(nodes, name, attributes) {
    return claim_element_base(nodes, name, attributes, element);
}
function claim_text(nodes, data) {
    return claim_node(nodes, (node) => node.nodeType === 3, (node) => {
        const dataStr = '' + data;
        if (node.data.startsWith(dataStr)) {
            if (node.data.length !== dataStr.length) {
                return node.splitText(dataStr.length);
            }
        }
        else {
            node.data = dataStr;
        }
    }, () => text(data), true // Text nodes should not update last index since it is likely not worth it to eliminate an increasing subsequence of actual elements
    );
}
function claim_space(nodes) {
    return claim_text(nodes, ' ');
}
function set_data(text, data) {
    data = '' + data;
    if (text.data === data)
        return;
    text.data = data;
}
function set_input_value(input, value) {
    input.value = value == null ? '' : value;
}
function select_option(select, value, mounting) {
    for (let i = 0; i < select.options.length; i += 1) {
        const option = select.options[i];
        if (option.__value === value) {
            option.selected = true;
            return;
        }
    }
    if (!mounting || value !== undefined) {
        select.selectedIndex = -1; // no option should be selected
    }
}
function toggle_class(element, name, toggle) {
    element.classList[toggle ? 'add' : 'remove'](name);
}

let current_component;
function set_current_component(component) {
    current_component = component;
}

const dirty_components = [];
const binding_callbacks = [];
let render_callbacks = [];
const flush_callbacks = [];
const resolved_promise = /* @__PURE__ */ Promise.resolve();
let update_scheduled = false;
function schedule_update() {
    if (!update_scheduled) {
        update_scheduled = true;
        resolved_promise.then(flush);
    }
}
function add_render_callback(fn) {
    render_callbacks.push(fn);
}
// flush() calls callbacks in this order:
// 1. All beforeUpdate callbacks, in order: parents before children
// 2. All bind:this callbacks, in reverse order: children before parents.
// 3. All afterUpdate callbacks, in order: parents before children. EXCEPT
//    for afterUpdates called during the initial onMount, which are called in
//    reverse order: children before parents.
// Since callbacks might update component values, which could trigger another
// call to flush(), the following steps guard against this:
// 1. During beforeUpdate, any updated components will be added to the
//    dirty_components array and will cause a reentrant call to flush(). Because
//    the flush index is kept outside the function, the reentrant call will pick
//    up where the earlier call left off and go through all dirty components. The
//    current_component value is saved and restored so that the reentrant call will
//    not interfere with the "parent" flush() call.
// 2. bind:this callbacks cannot trigger new flush() calls.
// 3. During afterUpdate, any updated components will NOT have their afterUpdate
//    callback called a second time; the seen_callbacks set, outside the flush()
//    function, guarantees this behavior.
const seen_callbacks = new Set();
let flushidx = 0; // Do *not* move this inside the flush() function
function flush() {
    // Do not reenter flush while dirty components are updated, as this can
    // result in an infinite loop. Instead, let the inner flush handle it.
    // Reentrancy is ok afterwards for bindings etc.
    if (flushidx !== 0) {
        return;
    }
    const saved_component = current_component;
    do {
        // first, call beforeUpdate functions
        // and update components
        try {
            while (flushidx < dirty_components.length) {
                const component = dirty_components[flushidx];
                flushidx++;
                set_current_component(component);
                update(component.$$);
            }
        }
        catch (e) {
            // reset dirty state to not end up in a deadlocked state and then rethrow
            dirty_components.length = 0;
            flushidx = 0;
            throw e;
        }
        set_current_component(null);
        dirty_components.length = 0;
        flushidx = 0;
        while (binding_callbacks.length)
            binding_callbacks.pop()();
        // then, once components are updated, call
        // afterUpdate functions. This may cause
        // subsequent updates...
        for (let i = 0; i < render_callbacks.length; i += 1) {
            const callback = render_callbacks[i];
            if (!seen_callbacks.has(callback)) {
                // ...so guard against infinite loops
                seen_callbacks.add(callback);
                callback();
            }
        }
        render_callbacks.length = 0;
    } while (dirty_components.length);
    while (flush_callbacks.length) {
        flush_callbacks.pop()();
    }
    update_scheduled = false;
    seen_callbacks.clear();
    set_current_component(saved_component);
}
function update($$) {
    if ($$.fragment !== null) {
        $$.update();
        run_all($$.before_update);
        const dirty = $$.dirty;
        $$.dirty = [-1];
        $$.fragment && $$.fragment.p($$.ctx, dirty);
        $$.after_update.forEach(add_render_callback);
    }
}
/**
 * Useful for example to execute remaining `afterUpdate` callbacks before executing `destroy`.
 */
function flush_render_callbacks(fns) {
    const filtered = [];
    const targets = [];
    render_callbacks.forEach((c) => fns.indexOf(c) === -1 ? filtered.push(c) : targets.push(c));
    targets.forEach((c) => c());
    render_callbacks = filtered;
}
const outroing = new Set();
function transition_in(block, local) {
    if (block && block.i) {
        outroing.delete(block);
        block.i(local);
    }
}
function mount_component(component, target, anchor, customElement) {
    const { fragment, after_update } = component.$$;
    fragment && fragment.m(target, anchor);
    if (!customElement) {
        // onMount happens before the initial afterUpdate
        add_render_callback(() => {
            const new_on_destroy = component.$$.on_mount.map(run).filter(is_function);
            // if the component was destroyed immediately
            // it will update the `$$.on_destroy` reference to `null`.
            // the destructured on_destroy may still reference to the old array
            if (component.$$.on_destroy) {
                component.$$.on_destroy.push(...new_on_destroy);
            }
            else {
                // Edge case - component was destroyed immediately,
                // most likely as a result of a binding initialising
                run_all(new_on_destroy);
            }
            component.$$.on_mount = [];
        });
    }
    after_update.forEach(add_render_callback);
}
function destroy_component(component, detaching) {
    const $$ = component.$$;
    if ($$.fragment !== null) {
        flush_render_callbacks($$.after_update);
        run_all($$.on_destroy);
        $$.fragment && $$.fragment.d(detaching);
        // TODO null out other refs, including component.$$ (but need to
        // preserve final state?)
        $$.on_destroy = $$.fragment = null;
        $$.ctx = [];
    }
}
function make_dirty(component, i) {
    if (component.$$.dirty[0] === -1) {
        dirty_components.push(component);
        schedule_update();
        component.$$.dirty.fill(0);
    }
    component.$$.dirty[(i / 31) | 0] |= (1 << (i % 31));
}
function init(component, options, instance, create_fragment, not_equal, props, append_styles, dirty = [-1]) {
    const parent_component = current_component;
    set_current_component(component);
    const $$ = component.$$ = {
        fragment: null,
        ctx: [],
        // state
        props,
        update: noop,
        not_equal,
        bound: blank_object(),
        // lifecycle
        on_mount: [],
        on_destroy: [],
        on_disconnect: [],
        before_update: [],
        after_update: [],
        context: new Map(options.context || (parent_component ? parent_component.$$.context : [])),
        // everything else
        callbacks: blank_object(),
        dirty,
        skip_bound: false,
        root: options.target || parent_component.$$.root
    };
    append_styles && append_styles($$.root);
    let ready = false;
    $$.ctx = instance
        ? instance(component, options.props || {}, (i, ret, ...rest) => {
            const value = rest.length ? rest[0] : ret;
            if ($$.ctx && not_equal($$.ctx[i], $$.ctx[i] = value)) {
                if (!$$.skip_bound && $$.bound[i])
                    $$.bound[i](value);
                if (ready)
                    make_dirty(component, i);
            }
            return ret;
        })
        : [];
    $$.update();
    ready = true;
    run_all($$.before_update);
    // `false` as a special case of no DOM component
    $$.fragment = create_fragment ? create_fragment($$.ctx) : false;
    if (options.target) {
        if (options.hydrate) {
            start_hydrating();
            const nodes = children(options.target);
            // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
            $$.fragment && $$.fragment.l(nodes);
            nodes.forEach(detach);
        }
        else {
            // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
            $$.fragment && $$.fragment.c();
        }
        if (options.intro)
            transition_in(component.$$.fragment);
        mount_component(component, options.target, options.anchor, options.customElement);
        end_hydrating();
        flush();
    }
    set_current_component(parent_component);
}
/**
 * Base class for Svelte components. Used when dev=false.
 */
class SvelteComponent {
    $destroy() {
        destroy_component(this, 1);
        this.$destroy = noop;
    }
    $on(type, callback) {
        if (!is_function(callback)) {
            return noop;
        }
        const callbacks = (this.$$.callbacks[type] || (this.$$.callbacks[type] = []));
        callbacks.push(callback);
        return () => {
            const index = callbacks.indexOf(callback);
            if (index !== -1)
                callbacks.splice(index, 1);
        };
    }
    $set($$props) {
        if (this.$$set && !is_empty($$props)) {
            this.$$.skip_bound = true;
            this.$$set($$props);
            this.$$.skip_bound = false;
        }
    }
}

/* generated by Svelte v3.59.1 */

function get_each_context(ctx, list, i) {
	const child_ctx = ctx.slice();
	child_ctx[20] = list[i];
	child_ctx[22] = i;
	return child_ctx;
}

function get_if_ctx(ctx) {
	const child_ctx = ctx.slice();
	const constants_0 = /*columns*/ child_ctx[0].whatsapp[/*i*/ child_ctx[22]];
	child_ctx[23] = constants_0;
	return child_ctx;
}

// (598:60) 
function create_if_block_6(ctx) {
	let t_value = /*columns*/ ctx[0].selected[/*i*/ ctx[22] - 1].name + "";
	let t;

	return {
		c() {
			t = text(t_value);
		},
		l(nodes) {
			t = claim_text(nodes, t_value);
		},
		m(target, anchor) {
			insert_hydration(target, t, anchor);
		},
		p(ctx, dirty) {
			if (dirty & /*columns*/ 1 && t_value !== (t_value = /*columns*/ ctx[0].selected[/*i*/ ctx[22] - 1].name + "")) set_data(t, t_value);
		},
		d(detaching) {
			if (detaching) detach(t);
		}
	};
}

// (596:28) {#if i === 0}
function create_if_block_5(ctx) {
	let t0;
	let t1;

	return {
		c() {
			t0 = text(/*totalEventSeats*/ ctx[1]);
			t1 = text(" Seats - Selected Randomly");
		},
		l(nodes) {
			t0 = claim_text(nodes, /*totalEventSeats*/ ctx[1]);
			t1 = claim_text(nodes, " Seats - Selected Randomly");
		},
		m(target, anchor) {
			insert_hydration(target, t0, anchor);
			insert_hydration(target, t1, anchor);
		},
		p(ctx, dirty) {
			if (dirty & /*totalEventSeats*/ 2) set_data(t0, /*totalEventSeats*/ ctx[1]);
		},
		d(detaching) {
			if (detaching) detach(t0);
			if (detaching) detach(t1);
		}
	};
}

// (607:60) 
function create_if_block_4(ctx) {
	let t_value = /*columns*/ ctx[0].waitlist[/*i*/ ctx[22] - 1].name + "";
	let t;

	return {
		c() {
			t = text(t_value);
		},
		l(nodes) {
			t = claim_text(nodes, t_value);
		},
		m(target, anchor) {
			insert_hydration(target, t, anchor);
		},
		p(ctx, dirty) {
			if (dirty & /*columns*/ 1 && t_value !== (t_value = /*columns*/ ctx[0].waitlist[/*i*/ ctx[22] - 1].name + "")) set_data(t, t_value);
		},
		d(detaching) {
			if (detaching) detach(t);
		}
	};
}

// (605:28) {#if i === 0}
function create_if_block_3(ctx) {
	let t0;
	let t1_value = /*columns*/ ctx[0].waitlist.length + "";
	let t1;
	let t2;

	return {
		c() {
			t0 = text("Waitlist (");
			t1 = text(t1_value);
			t2 = text(")");
		},
		l(nodes) {
			t0 = claim_text(nodes, "Waitlist (");
			t1 = claim_text(nodes, t1_value);
			t2 = claim_text(nodes, ")");
		},
		m(target, anchor) {
			insert_hydration(target, t0, anchor);
			insert_hydration(target, t1, anchor);
			insert_hydration(target, t2, anchor);
		},
		p(ctx, dirty) {
			if (dirty & /*columns*/ 1 && t1_value !== (t1_value = /*columns*/ ctx[0].waitlist.length + "")) set_data(t1, t1_value);
		},
		d(detaching) {
			if (detaching) detach(t0);
			if (detaching) detach(t1);
			if (detaching) detach(t2);
		}
	};
}

// (616:60) 
function create_if_block_2(ctx) {
	let t_value = /*columns*/ ctx[0].goodluck[/*i*/ ctx[22] - 1].name + "";
	let t;

	return {
		c() {
			t = text(t_value);
		},
		l(nodes) {
			t = claim_text(nodes, t_value);
		},
		m(target, anchor) {
			insert_hydration(target, t, anchor);
		},
		p(ctx, dirty) {
			if (dirty & /*columns*/ 1 && t_value !== (t_value = /*columns*/ ctx[0].goodluck[/*i*/ ctx[22] - 1].name + "")) set_data(t, t_value);
		},
		d(detaching) {
			if (detaching) detach(t);
		}
	};
}

// (614:28) {#if i === 0}
function create_if_block_1(ctx) {
	let t0;
	let t1_value = /*columns*/ ctx[0].goodluck.length + "";
	let t1;
	let t2;

	return {
		c() {
			t0 = text("Good Luck Next Time (");
			t1 = text(t1_value);
			t2 = text(")");
		},
		l(nodes) {
			t0 = claim_text(nodes, "Good Luck Next Time (");
			t1 = claim_text(nodes, t1_value);
			t2 = claim_text(nodes, ")");
		},
		m(target, anchor) {
			insert_hydration(target, t0, anchor);
			insert_hydration(target, t1, anchor);
			insert_hydration(target, t2, anchor);
		},
		p(ctx, dirty) {
			if (dirty & /*columns*/ 1 && t1_value !== (t1_value = /*columns*/ ctx[0].goodluck.length + "")) set_data(t1, t1_value);
		},
		d(detaching) {
			if (detaching) detach(t0);
			if (detaching) detach(t1);
			if (detaching) detach(t2);
		}
	};
}

// (628:28) {#if columns.whatsapp[i]}
function create_if_block(ctx) {
	let select;
	let option0;
	let t0;
	let option1;
	let t1;
	let option2;
	let t2;
	let select_value_value;
	let select_aria_label_value;
	let t3;
	let br;
	let t4;
	let button0;
	let t5;
	let button0_aria_label_value;
	let t6;
	let button1;
	let t7;
	let button1_aria_label_value;
	let mounted;
	let dispose;

	function change_handler(...args) {
		return /*change_handler*/ ctx[15](/*person*/ ctx[23], ...args);
	}

	function click_handler() {
		return /*click_handler*/ ctx[16](/*person*/ ctx[23]);
	}

	function click_handler_1() {
		return /*click_handler_1*/ ctx[17](/*person*/ ctx[23]);
	}

	return {
		c() {
			select = element("select");
			option0 = element("option");
			t0 = text("Member");
			option1 = element("option");
			t1 = text("Volunteer");
			option2 = element("option");
			t2 = text("Excluded");
			t3 = space();
			br = element("br");
			t4 = space();
			button0 = element("button");
			t5 = text("→ No Show");
			t6 = space();
			button1 = element("button");
			t7 = text("×");
			this.h();
		},
		l(nodes) {
			select = claim_element(nodes, "SELECT", { class: true, "aria-label": true });
			var select_nodes = children(select);
			option0 = claim_element(select_nodes, "OPTION", {});
			var option0_nodes = children(option0);
			t0 = claim_text(option0_nodes, "Member");
			option0_nodes.forEach(detach);
			option1 = claim_element(select_nodes, "OPTION", {});
			var option1_nodes = children(option1);
			t1 = claim_text(option1_nodes, "Volunteer");
			option1_nodes.forEach(detach);
			option2 = claim_element(select_nodes, "OPTION", {});
			var option2_nodes = children(option2);
			t2 = claim_text(option2_nodes, "Excluded");
			option2_nodes.forEach(detach);
			select_nodes.forEach(detach);
			t3 = claim_space(nodes);
			br = claim_element(nodes, "BR", {});
			t4 = claim_space(nodes);
			button0 = claim_element(nodes, "BUTTON", { class: true, "aria-label": true });
			var button0_nodes = children(button0);
			t5 = claim_text(button0_nodes, "→ No Show");
			button0_nodes.forEach(detach);
			t6 = claim_space(nodes);
			button1 = claim_element(nodes, "BUTTON", { class: true, "aria-label": true });
			var button1_nodes = children(button1);
			t7 = claim_text(button1_nodes, "×");
			button1_nodes.forEach(detach);
			this.h();
		},
		h() {
			option0.__value = "member";
			option0.value = option0.__value;
			option1.__value = "volunteer";
			option1.value = option1.__value;
			option2.__value = "excluded";
			option2.value = option2.__value;
			attr(select, "class", "status-select svelte-a2wj2b");
			attr(select, "aria-label", select_aria_label_value = "Change status for " + /*person*/ ctx[23].name);
			attr(button0, "class", "move-btn svelte-a2wj2b");
			attr(button0, "aria-label", button0_aria_label_value = "Move " + /*person*/ ctx[23].name + " to no-show list");
			attr(button1, "class", "delete-btn svelte-a2wj2b");
			attr(button1, "aria-label", button1_aria_label_value = "Delete " + /*person*/ ctx[23].name + " from list");
		},
		m(target, anchor) {
			insert_hydration(target, select, anchor);
			append_hydration(select, option0);
			append_hydration(option0, t0);
			append_hydration(select, option1);
			append_hydration(option1, t1);
			append_hydration(select, option2);
			append_hydration(option2, t2);
			select_option(select, /*person*/ ctx[23].status);
			insert_hydration(target, t3, anchor);
			insert_hydration(target, br, anchor);
			insert_hydration(target, t4, anchor);
			insert_hydration(target, button0, anchor);
			append_hydration(button0, t5);
			insert_hydration(target, t6, anchor);
			insert_hydration(target, button1, anchor);
			append_hydration(button1, t7);

			if (!mounted) {
				dispose = [
					listen(select, "change", change_handler),
					listen(button0, "click", click_handler),
					listen(button1, "click", click_handler_1)
				];

				mounted = true;
			}
		},
		p(new_ctx, dirty) {
			ctx = new_ctx;

			if (dirty & /*columns*/ 1 && select_value_value !== (select_value_value = /*person*/ ctx[23].status)) {
				select_option(select, /*person*/ ctx[23].status);
			}

			if (dirty & /*columns*/ 1 && select_aria_label_value !== (select_aria_label_value = "Change status for " + /*person*/ ctx[23].name)) {
				attr(select, "aria-label", select_aria_label_value);
			}

			if (dirty & /*columns*/ 1 && button0_aria_label_value !== (button0_aria_label_value = "Move " + /*person*/ ctx[23].name + " to no-show list")) {
				attr(button0, "aria-label", button0_aria_label_value);
			}

			if (dirty & /*columns*/ 1 && button1_aria_label_value !== (button1_aria_label_value = "Delete " + /*person*/ ctx[23].name + " from list")) {
				attr(button1, "aria-label", button1_aria_label_value);
			}
		},
		d(detaching) {
			if (detaching) detach(select);
			if (detaching) detach(t3);
			if (detaching) detach(br);
			if (detaching) detach(t4);
			if (detaching) detach(button0);
			if (detaching) detach(t6);
			if (detaching) detach(button1);
			mounted = false;
			run_all(dispose);
		}
	};
}

// (572:16) {#each Array(maxRows) as _, i}
function create_each_block(ctx) {
	let tr;
	let td0;
	let t0_value = (/*columns*/ ctx[0].whatsapp[/*i*/ ctx[22]]?.name || '') + "";
	let t0;
	let t1;
	let td1;
	let t2_value = (/*columns*/ ctx[0].excluded[/*i*/ ctx[22]]?.name || '') + "";
	let t2;
	let t3;
	let td2;
	let t4_value = (/*columns*/ ctx[0].members[/*i*/ ctx[22]]?.name || '') + "";
	let t4;
	let t5;
	let td3;
	let t6_value = (/*columns*/ ctx[0].volunteers[/*i*/ ctx[22]]?.name || '') + "";
	let t6;
	let t7;
	let td4;
	let t8;
	let td5;
	let t9;
	let td6;
	let t10;
	let td7;
	let t11_value = (/*columns*/ ctx[0].noShow[/*i*/ ctx[22]]?.name || '') + "";
	let t11;
	let t12;
	let td8;
	let t13;

	function select_block_type(ctx, dirty) {
		if (/*i*/ ctx[22] === 0) return create_if_block_5;
		if (/*columns*/ ctx[0].selected[/*i*/ ctx[22] - 1]) return create_if_block_6;
	}

	let current_block_type = select_block_type(ctx);
	let if_block0 = current_block_type && current_block_type(ctx);

	function select_block_type_1(ctx, dirty) {
		if (/*i*/ ctx[22] === 0) return create_if_block_3;
		if (/*columns*/ ctx[0].waitlist[/*i*/ ctx[22] - 1]) return create_if_block_4;
	}

	let current_block_type_1 = select_block_type_1(ctx);
	let if_block1 = current_block_type_1 && current_block_type_1(ctx);

	function select_block_type_2(ctx, dirty) {
		if (/*i*/ ctx[22] === 0) return create_if_block_1;
		if (/*columns*/ ctx[0].goodluck[/*i*/ ctx[22] - 1]) return create_if_block_2;
	}

	let current_block_type_2 = select_block_type_2(ctx);
	let if_block2 = current_block_type_2 && current_block_type_2(ctx);
	let if_block3 = /*columns*/ ctx[0].whatsapp[/*i*/ ctx[22]] && create_if_block(get_if_ctx(ctx));

	return {
		c() {
			tr = element("tr");
			td0 = element("td");
			t0 = text(t0_value);
			t1 = space();
			td1 = element("td");
			t2 = text(t2_value);
			t3 = space();
			td2 = element("td");
			t4 = text(t4_value);
			t5 = space();
			td3 = element("td");
			t6 = text(t6_value);
			t7 = space();
			td4 = element("td");
			if (if_block0) if_block0.c();
			t8 = space();
			td5 = element("td");
			if (if_block1) if_block1.c();
			t9 = space();
			td6 = element("td");
			if (if_block2) if_block2.c();
			t10 = space();
			td7 = element("td");
			t11 = text(t11_value);
			t12 = space();
			td8 = element("td");
			if (if_block3) if_block3.c();
			t13 = space();
			this.h();
		},
		l(nodes) {
			tr = claim_element(nodes, "TR", { class: true });
			var tr_nodes = children(tr);
			td0 = claim_element(tr_nodes, "TD", { class: true });
			var td0_nodes = children(td0);
			t0 = claim_text(td0_nodes, t0_value);
			td0_nodes.forEach(detach);
			t1 = claim_space(tr_nodes);
			td1 = claim_element(tr_nodes, "TD", { class: true });
			var td1_nodes = children(td1);
			t2 = claim_text(td1_nodes, t2_value);
			td1_nodes.forEach(detach);
			t3 = claim_space(tr_nodes);
			td2 = claim_element(tr_nodes, "TD", { class: true });
			var td2_nodes = children(td2);
			t4 = claim_text(td2_nodes, t4_value);
			td2_nodes.forEach(detach);
			t5 = claim_space(tr_nodes);
			td3 = claim_element(tr_nodes, "TD", { class: true });
			var td3_nodes = children(td3);
			t6 = claim_text(td3_nodes, t6_value);
			td3_nodes.forEach(detach);
			t7 = claim_space(tr_nodes);
			td4 = claim_element(tr_nodes, "TD", { class: true });
			var td4_nodes = children(td4);
			if (if_block0) if_block0.l(td4_nodes);
			td4_nodes.forEach(detach);
			t8 = claim_space(tr_nodes);
			td5 = claim_element(tr_nodes, "TD", { class: true });
			var td5_nodes = children(td5);
			if (if_block1) if_block1.l(td5_nodes);
			td5_nodes.forEach(detach);
			t9 = claim_space(tr_nodes);
			td6 = claim_element(tr_nodes, "TD", { class: true });
			var td6_nodes = children(td6);
			if (if_block2) if_block2.l(td6_nodes);
			td6_nodes.forEach(detach);
			t10 = claim_space(tr_nodes);
			td7 = claim_element(tr_nodes, "TD", { class: true });
			var td7_nodes = children(td7);
			t11 = claim_text(td7_nodes, t11_value);
			td7_nodes.forEach(detach);
			t12 = claim_space(tr_nodes);
			td8 = claim_element(tr_nodes, "TD", { class: true });
			var td8_nodes = children(td8);
			if (if_block3) if_block3.l(td8_nodes);
			td8_nodes.forEach(detach);
			t13 = claim_space(tr_nodes);
			tr_nodes.forEach(detach);
			this.h();
		},
		h() {
			attr(td0, "class", "whatsapp-col svelte-a2wj2b");
			attr(td1, "class", "excluded svelte-a2wj2b");
			attr(td2, "class", "member svelte-a2wj2b");
			attr(td3, "class", "volunteer svelte-a2wj2b");
			attr(td4, "class", "selected-col svelte-a2wj2b");
			toggle_class(td4, "seat-info", /*i*/ ctx[22] === 0);
			attr(td5, "class", "waitlist-col svelte-a2wj2b");
			toggle_class(td5, "seat-info", /*i*/ ctx[22] === 0);
			attr(td6, "class", "goodluck-col svelte-a2wj2b");
			toggle_class(td6, "seat-info", /*i*/ ctx[22] === 0);
			attr(td7, "class", "no-show svelte-a2wj2b");
			attr(td8, "class", "svelte-a2wj2b");
			attr(tr, "class", "svelte-a2wj2b");
		},
		m(target, anchor) {
			insert_hydration(target, tr, anchor);
			append_hydration(tr, td0);
			append_hydration(td0, t0);
			append_hydration(tr, t1);
			append_hydration(tr, td1);
			append_hydration(td1, t2);
			append_hydration(tr, t3);
			append_hydration(tr, td2);
			append_hydration(td2, t4);
			append_hydration(tr, t5);
			append_hydration(tr, td3);
			append_hydration(td3, t6);
			append_hydration(tr, t7);
			append_hydration(tr, td4);
			if (if_block0) if_block0.m(td4, null);
			append_hydration(tr, t8);
			append_hydration(tr, td5);
			if (if_block1) if_block1.m(td5, null);
			append_hydration(tr, t9);
			append_hydration(tr, td6);
			if (if_block2) if_block2.m(td6, null);
			append_hydration(tr, t10);
			append_hydration(tr, td7);
			append_hydration(td7, t11);
			append_hydration(tr, t12);
			append_hydration(tr, td8);
			if (if_block3) if_block3.m(td8, null);
			append_hydration(tr, t13);
		},
		p(ctx, dirty) {
			if (dirty & /*columns*/ 1 && t0_value !== (t0_value = (/*columns*/ ctx[0].whatsapp[/*i*/ ctx[22]]?.name || '') + "")) set_data(t0, t0_value);
			if (dirty & /*columns*/ 1 && t2_value !== (t2_value = (/*columns*/ ctx[0].excluded[/*i*/ ctx[22]]?.name || '') + "")) set_data(t2, t2_value);
			if (dirty & /*columns*/ 1 && t4_value !== (t4_value = (/*columns*/ ctx[0].members[/*i*/ ctx[22]]?.name || '') + "")) set_data(t4, t4_value);
			if (dirty & /*columns*/ 1 && t6_value !== (t6_value = (/*columns*/ ctx[0].volunteers[/*i*/ ctx[22]]?.name || '') + "")) set_data(t6, t6_value);

			if (current_block_type === (current_block_type = select_block_type(ctx)) && if_block0) {
				if_block0.p(ctx, dirty);
			} else {
				if (if_block0) if_block0.d(1);
				if_block0 = current_block_type && current_block_type(ctx);

				if (if_block0) {
					if_block0.c();
					if_block0.m(td4, null);
				}
			}

			if (current_block_type_1 === (current_block_type_1 = select_block_type_1(ctx)) && if_block1) {
				if_block1.p(ctx, dirty);
			} else {
				if (if_block1) if_block1.d(1);
				if_block1 = current_block_type_1 && current_block_type_1(ctx);

				if (if_block1) {
					if_block1.c();
					if_block1.m(td5, null);
				}
			}

			if (current_block_type_2 === (current_block_type_2 = select_block_type_2(ctx)) && if_block2) {
				if_block2.p(ctx, dirty);
			} else {
				if (if_block2) if_block2.d(1);
				if_block2 = current_block_type_2 && current_block_type_2(ctx);

				if (if_block2) {
					if_block2.c();
					if_block2.m(td6, null);
				}
			}

			if (dirty & /*columns*/ 1 && t11_value !== (t11_value = (/*columns*/ ctx[0].noShow[/*i*/ ctx[22]]?.name || '') + "")) set_data(t11, t11_value);

			if (/*columns*/ ctx[0].whatsapp[/*i*/ ctx[22]]) {
				if (if_block3) {
					if_block3.p(get_if_ctx(ctx), dirty);
				} else {
					if_block3 = create_if_block(get_if_ctx(ctx));
					if_block3.c();
					if_block3.m(td8, null);
				}
			} else if (if_block3) {
				if_block3.d(1);
				if_block3 = null;
			}
		},
		d(detaching) {
			if (detaching) detach(tr);

			if (if_block0) {
				if_block0.d();
			}

			if (if_block1) {
				if_block1.d();
			}

			if (if_block2) {
				if_block2.d();
			}

			if (if_block3) if_block3.d();
		}
	};
}

function create_fragment(ctx) {
	let section;
	let div0;
	let h1;
	let t0;
	let t1;
	let div6;
	let div1;
	let label0;
	let t2;
	let t3;
	let textarea;
	let t4;
	let div2;
	let span0;
	let t5;
	let t6;
	let button0;
	let t7;
	let t8;
	let div3;
	let label1;
	let t9;
	let t10;
	let input;
	let t11;
	let div4;
	let span1;
	let t12;
	let t13;
	let button1;
	let t14;
	let t15;
	let div5;
	let span2;
	let t16;
	let t17;
	let button2;
	let t18;
	let t19;
	let div31;
	let div9;
	let div7;
	let t20_value = /*stats*/ ctx[3].total + "";
	let t20;
	let t21;
	let div8;
	let t22;
	let t23;
	let div12;
	let div10;
	let t24_value = /*stats*/ ctx[3].excluded + "";
	let t24;
	let t25;
	let div11;
	let t26;
	let t27;
	let div15;
	let div13;
	let t28_value = /*stats*/ ctx[3].members + "";
	let t28;
	let t29;
	let div14;
	let t30;
	let t31;
	let div18;
	let div16;
	let t32_value = /*stats*/ ctx[3].volunteers + "";
	let t32;
	let t33;
	let div17;
	let t34;
	let t35;
	let div21;
	let div19;
	let t36_value = /*stats*/ ctx[3].selected + "";
	let t36;
	let t37;
	let div20;
	let t38;
	let t39;
	let t40;
	let t41;
	let div24;
	let div22;
	let t42_value = /*stats*/ ctx[3].waitlist + "";
	let t42;
	let t43;
	let div23;
	let t44;
	let t45;
	let div27;
	let div25;
	let t46_value = /*stats*/ ctx[3].goodluck + "";
	let t46;
	let t47;
	let div26;
	let t48;
	let t49;
	let div30;
	let div28;
	let t50_value = /*stats*/ ctx[3].noShow + "";
	let t50;
	let t51;
	let div29;
	let t52;
	let t53;
	let div32;
	let table;
	let thead;
	let tr;
	let th0;
	let t54;
	let t55;
	let th1;
	let t56;
	let t57;
	let th2;
	let t58;
	let t59;
	let th3;
	let t60;
	let t61;
	let th4;
	let t62;
	let t63;
	let t64;
	let t65;
	let th5;
	let t66;
	let t67;
	let th6;
	let t68;
	let t69;
	let th7;
	let t70;
	let t71;
	let th8;
	let t72;
	let t73;
	let tbody;
	let mounted;
	let dispose;
	let each_value = Array(/*maxRows*/ ctx[4]);
	let each_blocks = [];

	for (let i = 0; i < each_value.length; i += 1) {
		each_blocks[i] = create_each_block(get_each_context(ctx, each_value, i));
	}

	return {
		c() {
			section = element("section");
			div0 = element("div");
			h1 = element("h1");
			t0 = text("Event Registration Tracker");
			t1 = space();
			div6 = element("div");
			div1 = element("div");
			label0 = element("label");
			t2 = text("Bulk Add from WhatsApp (one name per line):");
			t3 = space();
			textarea = element("textarea");
			t4 = space();
			div2 = element("div");
			span0 = element("span");
			t5 = text(" ");
			t6 = space();
			button0 = element("button");
			t7 = text("Add All");
			t8 = space();
			div3 = element("div");
			label1 = element("label");
			t9 = text("Total Event Seats:");
			t10 = space();
			input = element("input");
			t11 = space();
			div4 = element("div");
			span1 = element("span");
			t12 = text(" ");
			t13 = space();
			button1 = element("button");
			t14 = text("Randomize Seats");
			t15 = space();
			div5 = element("div");
			span2 = element("span");
			t16 = text(" ");
			t17 = space();
			button2 = element("button");
			t18 = text("Export CSV");
			t19 = space();
			div31 = element("div");
			div9 = element("div");
			div7 = element("div");
			t20 = text(t20_value);
			t21 = space();
			div8 = element("div");
			t22 = text("Total WhatsApp");
			t23 = space();
			div12 = element("div");
			div10 = element("div");
			t24 = text(t24_value);
			t25 = space();
			div11 = element("div");
			t26 = text("Excluded from Beginning");
			t27 = space();
			div15 = element("div");
			div13 = element("div");
			t28 = text(t28_value);
			t29 = space();
			div14 = element("div");
			t30 = text("Members");
			t31 = space();
			div18 = element("div");
			div16 = element("div");
			t32 = text(t32_value);
			t33 = space();
			div17 = element("div");
			t34 = text("Volunteers");
			t35 = space();
			div21 = element("div");
			div19 = element("div");
			t36 = text(t36_value);
			t37 = space();
			div20 = element("div");
			t38 = text("Selected (");
			t39 = text(/*totalEventSeats*/ ctx[1]);
			t40 = text(" Seats)");
			t41 = space();
			div24 = element("div");
			div22 = element("div");
			t42 = text(t42_value);
			t43 = space();
			div23 = element("div");
			t44 = text("Waitlist");
			t45 = space();
			div27 = element("div");
			div25 = element("div");
			t46 = text(t46_value);
			t47 = space();
			div26 = element("div");
			t48 = text("Good Luck Next Time");
			t49 = space();
			div30 = element("div");
			div28 = element("div");
			t50 = text(t50_value);
			t51 = space();
			div29 = element("div");
			t52 = text("Did Not Attend");
			t53 = space();
			div32 = element("div");
			table = element("table");
			thead = element("thead");
			tr = element("tr");
			th0 = element("th");
			t54 = text("From WhatsApp");
			t55 = space();
			th1 = element("th");
			t56 = text("Excluded from Beginning");
			t57 = space();
			th2 = element("th");
			t58 = text("Members");
			t59 = space();
			th3 = element("th");
			t60 = text("Volunteers");
			t61 = space();
			th4 = element("th");
			t62 = text("Selected (");
			t63 = text(/*totalEventSeats*/ ctx[1]);
			t64 = text(" Seats)");
			t65 = space();
			th5 = element("th");
			t66 = text("Waitlist");
			t67 = space();
			th6 = element("th");
			t68 = text("Good Luck Next Time");
			t69 = space();
			th7 = element("th");
			t70 = text("People that Registered and Did Not Attend");
			t71 = space();
			th8 = element("th");
			t72 = text("Actions");
			t73 = space();
			tbody = element("tbody");

			for (let i = 0; i < each_blocks.length; i += 1) {
				each_blocks[i].c();
			}

			this.h();
		},
		l(nodes) {
			section = claim_element(nodes, "SECTION", { class: true });
			var section_nodes = children(section);
			div0 = claim_element(section_nodes, "DIV", { class: true });
			var div0_nodes = children(div0);
			h1 = claim_element(div0_nodes, "H1", { class: true });
			var h1_nodes = children(h1);
			t0 = claim_text(h1_nodes, "Event Registration Tracker");
			h1_nodes.forEach(detach);
			div0_nodes.forEach(detach);
			t1 = claim_space(section_nodes);
			div6 = claim_element(section_nodes, "DIV", { class: true });
			var div6_nodes = children(div6);
			div1 = claim_element(div6_nodes, "DIV", { class: true });
			var div1_nodes = children(div1);
			label0 = claim_element(div1_nodes, "LABEL", { for: true, class: true });
			var label0_nodes = children(label0);
			t2 = claim_text(label0_nodes, "Bulk Add from WhatsApp (one name per line):");
			label0_nodes.forEach(detach);
			t3 = claim_space(div1_nodes);

			textarea = claim_element(div1_nodes, "TEXTAREA", {
				placeholder: true,
				"aria-label": true,
				id: true,
				class: true
			});

			children(textarea).forEach(detach);
			div1_nodes.forEach(detach);
			t4 = claim_space(div6_nodes);
			div2 = claim_element(div6_nodes, "DIV", { class: true });
			var div2_nodes = children(div2);
			span0 = claim_element(div2_nodes, "SPAN", { class: true });
			var span0_nodes = children(span0);
			t5 = claim_text(span0_nodes, " ");
			span0_nodes.forEach(detach);
			t6 = claim_space(div2_nodes);
			button0 = claim_element(div2_nodes, "BUTTON", { "aria-label": true, class: true });
			var button0_nodes = children(button0);
			t7 = claim_text(button0_nodes, "Add All");
			button0_nodes.forEach(detach);
			div2_nodes.forEach(detach);
			t8 = claim_space(div6_nodes);
			div3 = claim_element(div6_nodes, "DIV", { class: true });
			var div3_nodes = children(div3);
			label1 = claim_element(div3_nodes, "LABEL", { for: true, class: true });
			var label1_nodes = children(label1);
			t9 = claim_text(label1_nodes, "Total Event Seats:");
			label1_nodes.forEach(detach);
			t10 = claim_space(div3_nodes);

			input = claim_element(div3_nodes, "INPUT", {
				type: true,
				min: true,
				max: true,
				"aria-label": true,
				id: true,
				class: true
			});

			div3_nodes.forEach(detach);
			t11 = claim_space(div6_nodes);
			div4 = claim_element(div6_nodes, "DIV", { class: true });
			var div4_nodes = children(div4);
			span1 = claim_element(div4_nodes, "SPAN", { class: true });
			var span1_nodes = children(span1);
			t12 = claim_text(span1_nodes, " ");
			span1_nodes.forEach(detach);
			t13 = claim_space(div4_nodes);
			button1 = claim_element(div4_nodes, "BUTTON", { class: true, "aria-label": true });
			var button1_nodes = children(button1);
			t14 = claim_text(button1_nodes, "Randomize Seats");
			button1_nodes.forEach(detach);
			div4_nodes.forEach(detach);
			t15 = claim_space(div6_nodes);
			div5 = claim_element(div6_nodes, "DIV", { class: true });
			var div5_nodes = children(div5);
			span2 = claim_element(div5_nodes, "SPAN", { class: true });
			var span2_nodes = children(span2);
			t16 = claim_text(span2_nodes, " ");
			span2_nodes.forEach(detach);
			t17 = claim_space(div5_nodes);
			button2 = claim_element(div5_nodes, "BUTTON", { "aria-label": true, class: true });
			var button2_nodes = children(button2);
			t18 = claim_text(button2_nodes, "Export CSV");
			button2_nodes.forEach(detach);
			div5_nodes.forEach(detach);
			div6_nodes.forEach(detach);
			t19 = claim_space(section_nodes);
			div31 = claim_element(section_nodes, "DIV", { class: true });
			var div31_nodes = children(div31);
			div9 = claim_element(div31_nodes, "DIV", { class: true });
			var div9_nodes = children(div9);
			div7 = claim_element(div9_nodes, "DIV", { class: true });
			var div7_nodes = children(div7);
			t20 = claim_text(div7_nodes, t20_value);
			div7_nodes.forEach(detach);
			t21 = claim_space(div9_nodes);
			div8 = claim_element(div9_nodes, "DIV", { class: true });
			var div8_nodes = children(div8);
			t22 = claim_text(div8_nodes, "Total WhatsApp");
			div8_nodes.forEach(detach);
			div9_nodes.forEach(detach);
			t23 = claim_space(div31_nodes);
			div12 = claim_element(div31_nodes, "DIV", { class: true });
			var div12_nodes = children(div12);
			div10 = claim_element(div12_nodes, "DIV", { class: true });
			var div10_nodes = children(div10);
			t24 = claim_text(div10_nodes, t24_value);
			div10_nodes.forEach(detach);
			t25 = claim_space(div12_nodes);
			div11 = claim_element(div12_nodes, "DIV", { class: true });
			var div11_nodes = children(div11);
			t26 = claim_text(div11_nodes, "Excluded from Beginning");
			div11_nodes.forEach(detach);
			div12_nodes.forEach(detach);
			t27 = claim_space(div31_nodes);
			div15 = claim_element(div31_nodes, "DIV", { class: true });
			var div15_nodes = children(div15);
			div13 = claim_element(div15_nodes, "DIV", { class: true });
			var div13_nodes = children(div13);
			t28 = claim_text(div13_nodes, t28_value);
			div13_nodes.forEach(detach);
			t29 = claim_space(div15_nodes);
			div14 = claim_element(div15_nodes, "DIV", { class: true });
			var div14_nodes = children(div14);
			t30 = claim_text(div14_nodes, "Members");
			div14_nodes.forEach(detach);
			div15_nodes.forEach(detach);
			t31 = claim_space(div31_nodes);
			div18 = claim_element(div31_nodes, "DIV", { class: true });
			var div18_nodes = children(div18);
			div16 = claim_element(div18_nodes, "DIV", { class: true });
			var div16_nodes = children(div16);
			t32 = claim_text(div16_nodes, t32_value);
			div16_nodes.forEach(detach);
			t33 = claim_space(div18_nodes);
			div17 = claim_element(div18_nodes, "DIV", { class: true });
			var div17_nodes = children(div17);
			t34 = claim_text(div17_nodes, "Volunteers");
			div17_nodes.forEach(detach);
			div18_nodes.forEach(detach);
			t35 = claim_space(div31_nodes);
			div21 = claim_element(div31_nodes, "DIV", { class: true });
			var div21_nodes = children(div21);
			div19 = claim_element(div21_nodes, "DIV", { class: true });
			var div19_nodes = children(div19);
			t36 = claim_text(div19_nodes, t36_value);
			div19_nodes.forEach(detach);
			t37 = claim_space(div21_nodes);
			div20 = claim_element(div21_nodes, "DIV", { class: true });
			var div20_nodes = children(div20);
			t38 = claim_text(div20_nodes, "Selected (");
			t39 = claim_text(div20_nodes, /*totalEventSeats*/ ctx[1]);
			t40 = claim_text(div20_nodes, " Seats)");
			div20_nodes.forEach(detach);
			div21_nodes.forEach(detach);
			t41 = claim_space(div31_nodes);
			div24 = claim_element(div31_nodes, "DIV", { class: true });
			var div24_nodes = children(div24);
			div22 = claim_element(div24_nodes, "DIV", { class: true });
			var div22_nodes = children(div22);
			t42 = claim_text(div22_nodes, t42_value);
			div22_nodes.forEach(detach);
			t43 = claim_space(div24_nodes);
			div23 = claim_element(div24_nodes, "DIV", { class: true });
			var div23_nodes = children(div23);
			t44 = claim_text(div23_nodes, "Waitlist");
			div23_nodes.forEach(detach);
			div24_nodes.forEach(detach);
			t45 = claim_space(div31_nodes);
			div27 = claim_element(div31_nodes, "DIV", { class: true });
			var div27_nodes = children(div27);
			div25 = claim_element(div27_nodes, "DIV", { class: true });
			var div25_nodes = children(div25);
			t46 = claim_text(div25_nodes, t46_value);
			div25_nodes.forEach(detach);
			t47 = claim_space(div27_nodes);
			div26 = claim_element(div27_nodes, "DIV", { class: true });
			var div26_nodes = children(div26);
			t48 = claim_text(div26_nodes, "Good Luck Next Time");
			div26_nodes.forEach(detach);
			div27_nodes.forEach(detach);
			t49 = claim_space(div31_nodes);
			div30 = claim_element(div31_nodes, "DIV", { class: true });
			var div30_nodes = children(div30);
			div28 = claim_element(div30_nodes, "DIV", { class: true });
			var div28_nodes = children(div28);
			t50 = claim_text(div28_nodes, t50_value);
			div28_nodes.forEach(detach);
			t51 = claim_space(div30_nodes);
			div29 = claim_element(div30_nodes, "DIV", { class: true });
			var div29_nodes = children(div29);
			t52 = claim_text(div29_nodes, "Did Not Attend");
			div29_nodes.forEach(detach);
			div30_nodes.forEach(detach);
			div31_nodes.forEach(detach);
			t53 = claim_space(section_nodes);
			div32 = claim_element(section_nodes, "DIV", { class: true });
			var div32_nodes = children(div32);
			table = claim_element(div32_nodes, "TABLE", { class: true });
			var table_nodes = children(table);
			thead = claim_element(table_nodes, "THEAD", {});
			var thead_nodes = children(thead);
			tr = claim_element(thead_nodes, "TR", {});
			var tr_nodes = children(tr);
			th0 = claim_element(tr_nodes, "TH", { class: true });
			var th0_nodes = children(th0);
			t54 = claim_text(th0_nodes, "From WhatsApp");
			th0_nodes.forEach(detach);
			t55 = claim_space(tr_nodes);
			th1 = claim_element(tr_nodes, "TH", { class: true });
			var th1_nodes = children(th1);
			t56 = claim_text(th1_nodes, "Excluded from Beginning");
			th1_nodes.forEach(detach);
			t57 = claim_space(tr_nodes);
			th2 = claim_element(tr_nodes, "TH", { class: true });
			var th2_nodes = children(th2);
			t58 = claim_text(th2_nodes, "Members");
			th2_nodes.forEach(detach);
			t59 = claim_space(tr_nodes);
			th3 = claim_element(tr_nodes, "TH", { class: true });
			var th3_nodes = children(th3);
			t60 = claim_text(th3_nodes, "Volunteers");
			th3_nodes.forEach(detach);
			t61 = claim_space(tr_nodes);
			th4 = claim_element(tr_nodes, "TH", { class: true });
			var th4_nodes = children(th4);
			t62 = claim_text(th4_nodes, "Selected (");
			t63 = claim_text(th4_nodes, /*totalEventSeats*/ ctx[1]);
			t64 = claim_text(th4_nodes, " Seats)");
			th4_nodes.forEach(detach);
			t65 = claim_space(tr_nodes);
			th5 = claim_element(tr_nodes, "TH", { class: true });
			var th5_nodes = children(th5);
			t66 = claim_text(th5_nodes, "Waitlist");
			th5_nodes.forEach(detach);
			t67 = claim_space(tr_nodes);
			th6 = claim_element(tr_nodes, "TH", { class: true });
			var th6_nodes = children(th6);
			t68 = claim_text(th6_nodes, "Good Luck Next Time");
			th6_nodes.forEach(detach);
			t69 = claim_space(tr_nodes);
			th7 = claim_element(tr_nodes, "TH", { class: true });
			var th7_nodes = children(th7);
			t70 = claim_text(th7_nodes, "People that Registered and Did Not Attend");
			th7_nodes.forEach(detach);
			t71 = claim_space(tr_nodes);
			th8 = claim_element(tr_nodes, "TH", { class: true });
			var th8_nodes = children(th8);
			t72 = claim_text(th8_nodes, "Actions");
			th8_nodes.forEach(detach);
			tr_nodes.forEach(detach);
			thead_nodes.forEach(detach);
			t73 = claim_space(table_nodes);
			tbody = claim_element(table_nodes, "TBODY", {});
			var tbody_nodes = children(tbody);

			for (let i = 0; i < each_blocks.length; i += 1) {
				each_blocks[i].l(tbody_nodes);
			}

			tbody_nodes.forEach(detach);
			table_nodes.forEach(detach);
			div32_nodes.forEach(detach);
			section_nodes.forEach(detach);
			this.h();
		},
		h() {
			attr(h1, "class", "svelte-a2wj2b");
			attr(div0, "class", "header svelte-a2wj2b");
			attr(label0, "for", "bulkNames");
			attr(label0, "class", "svelte-a2wj2b");
			attr(textarea, "placeholder", "• Person 1 • Person 2 Person 3 ...");
			attr(textarea, "aria-label", "Bulk add names from WhatsApp list");
			attr(textarea, "id", "bulkNames");
			attr(textarea, "class", "svelte-a2wj2b");
			attr(div1, "class", "control-group svelte-a2wj2b");
			attr(span0, "class", "svelte-a2wj2b");
			attr(button0, "aria-label", "Add all people from bulk input");
			attr(button0, "class", "svelte-a2wj2b");
			attr(div2, "class", "control-group svelte-a2wj2b");
			attr(label1, "for", "totalSeats");
			attr(label1, "class", "svelte-a2wj2b");
			attr(input, "type", "number");
			attr(input, "min", "1");
			attr(input, "max", "50");
			attr(input, "aria-label", "Total event seats");
			attr(input, "id", "totalSeats");
			attr(input, "class", "svelte-a2wj2b");
			attr(div3, "class", "control-group svelte-a2wj2b");
			attr(span1, "class", "svelte-a2wj2b");
			attr(button1, "class", "randomize-btn svelte-a2wj2b");
			attr(button1, "aria-label", "Randomly assign seats to eligible people");
			attr(div4, "class", "control-group svelte-a2wj2b");
			attr(span2, "class", "svelte-a2wj2b");
			attr(button2, "aria-label", "Export registration data as CSV file");
			attr(button2, "class", "svelte-a2wj2b");
			attr(div5, "class", "control-group svelte-a2wj2b");
			attr(div6, "class", "controls svelte-a2wj2b");
			attr(div7, "class", "stat-number svelte-a2wj2b");
			attr(div8, "class", "stat-label svelte-a2wj2b");
			attr(div9, "class", "stat-card svelte-a2wj2b");
			attr(div10, "class", "stat-number svelte-a2wj2b");
			attr(div11, "class", "stat-label svelte-a2wj2b");
			attr(div12, "class", "stat-card svelte-a2wj2b");
			attr(div13, "class", "stat-number svelte-a2wj2b");
			attr(div14, "class", "stat-label svelte-a2wj2b");
			attr(div15, "class", "stat-card svelte-a2wj2b");
			attr(div16, "class", "stat-number svelte-a2wj2b");
			attr(div17, "class", "stat-label svelte-a2wj2b");
			attr(div18, "class", "stat-card svelte-a2wj2b");
			attr(div19, "class", "stat-number svelte-a2wj2b");
			attr(div20, "class", "stat-label svelte-a2wj2b");
			attr(div21, "class", "stat-card svelte-a2wj2b");
			attr(div22, "class", "stat-number svelte-a2wj2b");
			attr(div23, "class", "stat-label svelte-a2wj2b");
			attr(div24, "class", "stat-card svelte-a2wj2b");
			attr(div25, "class", "stat-number svelte-a2wj2b");
			attr(div26, "class", "stat-label svelte-a2wj2b");
			attr(div27, "class", "stat-card svelte-a2wj2b");
			attr(div28, "class", "stat-number svelte-a2wj2b");
			attr(div29, "class", "stat-label svelte-a2wj2b");
			attr(div30, "class", "stat-card svelte-a2wj2b");
			attr(div31, "class", "stats svelte-a2wj2b");
			attr(th0, "class", "svelte-a2wj2b");
			attr(th1, "class", "svelte-a2wj2b");
			attr(th2, "class", "svelte-a2wj2b");
			attr(th3, "class", "svelte-a2wj2b");
			attr(th4, "class", "svelte-a2wj2b");
			attr(th5, "class", "svelte-a2wj2b");
			attr(th6, "class", "svelte-a2wj2b");
			attr(th7, "class", "svelte-a2wj2b");
			attr(th8, "class", "svelte-a2wj2b");
			attr(table, "class", "svelte-a2wj2b");
			attr(div32, "class", "table-container svelte-a2wj2b");
			attr(section, "class", "container svelte-a2wj2b");
		},
		m(target, anchor) {
			insert_hydration(target, section, anchor);
			append_hydration(section, div0);
			append_hydration(div0, h1);
			append_hydration(h1, t0);
			append_hydration(section, t1);
			append_hydration(section, div6);
			append_hydration(div6, div1);
			append_hydration(div1, label0);
			append_hydration(label0, t2);
			append_hydration(div1, t3);
			append_hydration(div1, textarea);
			set_input_value(textarea, /*bulkNames*/ ctx[2]);
			append_hydration(div6, t4);
			append_hydration(div6, div2);
			append_hydration(div2, span0);
			append_hydration(span0, t5);
			append_hydration(div2, t6);
			append_hydration(div2, button0);
			append_hydration(button0, t7);
			append_hydration(div6, t8);
			append_hydration(div6, div3);
			append_hydration(div3, label1);
			append_hydration(label1, t9);
			append_hydration(div3, t10);
			append_hydration(div3, input);
			set_input_value(input, /*totalEventSeats*/ ctx[1]);
			append_hydration(div6, t11);
			append_hydration(div6, div4);
			append_hydration(div4, span1);
			append_hydration(span1, t12);
			append_hydration(div4, t13);
			append_hydration(div4, button1);
			append_hydration(button1, t14);
			append_hydration(div6, t15);
			append_hydration(div6, div5);
			append_hydration(div5, span2);
			append_hydration(span2, t16);
			append_hydration(div5, t17);
			append_hydration(div5, button2);
			append_hydration(button2, t18);
			append_hydration(section, t19);
			append_hydration(section, div31);
			append_hydration(div31, div9);
			append_hydration(div9, div7);
			append_hydration(div7, t20);
			append_hydration(div9, t21);
			append_hydration(div9, div8);
			append_hydration(div8, t22);
			append_hydration(div31, t23);
			append_hydration(div31, div12);
			append_hydration(div12, div10);
			append_hydration(div10, t24);
			append_hydration(div12, t25);
			append_hydration(div12, div11);
			append_hydration(div11, t26);
			append_hydration(div31, t27);
			append_hydration(div31, div15);
			append_hydration(div15, div13);
			append_hydration(div13, t28);
			append_hydration(div15, t29);
			append_hydration(div15, div14);
			append_hydration(div14, t30);
			append_hydration(div31, t31);
			append_hydration(div31, div18);
			append_hydration(div18, div16);
			append_hydration(div16, t32);
			append_hydration(div18, t33);
			append_hydration(div18, div17);
			append_hydration(div17, t34);
			append_hydration(div31, t35);
			append_hydration(div31, div21);
			append_hydration(div21, div19);
			append_hydration(div19, t36);
			append_hydration(div21, t37);
			append_hydration(div21, div20);
			append_hydration(div20, t38);
			append_hydration(div20, t39);
			append_hydration(div20, t40);
			append_hydration(div31, t41);
			append_hydration(div31, div24);
			append_hydration(div24, div22);
			append_hydration(div22, t42);
			append_hydration(div24, t43);
			append_hydration(div24, div23);
			append_hydration(div23, t44);
			append_hydration(div31, t45);
			append_hydration(div31, div27);
			append_hydration(div27, div25);
			append_hydration(div25, t46);
			append_hydration(div27, t47);
			append_hydration(div27, div26);
			append_hydration(div26, t48);
			append_hydration(div31, t49);
			append_hydration(div31, div30);
			append_hydration(div30, div28);
			append_hydration(div28, t50);
			append_hydration(div30, t51);
			append_hydration(div30, div29);
			append_hydration(div29, t52);
			append_hydration(section, t53);
			append_hydration(section, div32);
			append_hydration(div32, table);
			append_hydration(table, thead);
			append_hydration(thead, tr);
			append_hydration(tr, th0);
			append_hydration(th0, t54);
			append_hydration(tr, t55);
			append_hydration(tr, th1);
			append_hydration(th1, t56);
			append_hydration(tr, t57);
			append_hydration(tr, th2);
			append_hydration(th2, t58);
			append_hydration(tr, t59);
			append_hydration(tr, th3);
			append_hydration(th3, t60);
			append_hydration(tr, t61);
			append_hydration(tr, th4);
			append_hydration(th4, t62);
			append_hydration(th4, t63);
			append_hydration(th4, t64);
			append_hydration(tr, t65);
			append_hydration(tr, th5);
			append_hydration(th5, t66);
			append_hydration(tr, t67);
			append_hydration(tr, th6);
			append_hydration(th6, t68);
			append_hydration(tr, t69);
			append_hydration(tr, th7);
			append_hydration(th7, t70);
			append_hydration(tr, t71);
			append_hydration(tr, th8);
			append_hydration(th8, t72);
			append_hydration(table, t73);
			append_hydration(table, tbody);

			for (let i = 0; i < each_blocks.length; i += 1) {
				if (each_blocks[i]) {
					each_blocks[i].m(tbody, null);
				}
			}

			if (!mounted) {
				dispose = [
					listen(textarea, "input", /*textarea_input_handler*/ ctx[13]),
					listen(button0, "click", /*bulkAddPeople*/ ctx[5]),
					listen(input, "input", /*input_input_handler*/ ctx[14]),
					listen(button1, "click", /*randomizeSeats*/ ctx[9]),
					listen(button2, "click", /*exportData*/ ctx[10])
				];

				mounted = true;
			}
		},
		p(ctx, [dirty]) {
			if (dirty & /*bulkNames*/ 4) {
				set_input_value(textarea, /*bulkNames*/ ctx[2]);
			}

			if (dirty & /*totalEventSeats*/ 2 && to_number(input.value) !== /*totalEventSeats*/ ctx[1]) {
				set_input_value(input, /*totalEventSeats*/ ctx[1]);
			}

			if (dirty & /*stats*/ 8 && t20_value !== (t20_value = /*stats*/ ctx[3].total + "")) set_data(t20, t20_value);
			if (dirty & /*stats*/ 8 && t24_value !== (t24_value = /*stats*/ ctx[3].excluded + "")) set_data(t24, t24_value);
			if (dirty & /*stats*/ 8 && t28_value !== (t28_value = /*stats*/ ctx[3].members + "")) set_data(t28, t28_value);
			if (dirty & /*stats*/ 8 && t32_value !== (t32_value = /*stats*/ ctx[3].volunteers + "")) set_data(t32, t32_value);
			if (dirty & /*stats*/ 8 && t36_value !== (t36_value = /*stats*/ ctx[3].selected + "")) set_data(t36, t36_value);
			if (dirty & /*totalEventSeats*/ 2) set_data(t39, /*totalEventSeats*/ ctx[1]);
			if (dirty & /*stats*/ 8 && t42_value !== (t42_value = /*stats*/ ctx[3].waitlist + "")) set_data(t42, t42_value);
			if (dirty & /*stats*/ 8 && t46_value !== (t46_value = /*stats*/ ctx[3].goodluck + "")) set_data(t46, t46_value);
			if (dirty & /*stats*/ 8 && t50_value !== (t50_value = /*stats*/ ctx[3].noShow + "")) set_data(t50, t50_value);
			if (dirty & /*totalEventSeats*/ 2) set_data(t63, /*totalEventSeats*/ ctx[1]);

			if (dirty & /*columns, deletePerson, moveToNoShow, updatePersonStatus, totalEventSeats, maxRows*/ 467) {
				each_value = Array(/*maxRows*/ ctx[4]);
				let i;

				for (i = 0; i < each_value.length; i += 1) {
					const child_ctx = get_each_context(ctx, each_value, i);

					if (each_blocks[i]) {
						each_blocks[i].p(child_ctx, dirty);
					} else {
						each_blocks[i] = create_each_block(child_ctx);
						each_blocks[i].c();
						each_blocks[i].m(tbody, null);
					}
				}

				for (; i < each_blocks.length; i += 1) {
					each_blocks[i].d(1);
				}

				each_blocks.length = each_value.length;
			}
		},
		i: noop,
		o: noop,
		d(detaching) {
			if (detaching) detach(section);
			destroy_each(each_blocks, detaching);
			mounted = false;
			run_all(dispose);
		}
	};
}

function instance($$self, $$props, $$invalidate) {
	let columns;
	let maxRows;
	let stats;
	let { props } = $$props;
	let people = [];
	let nextId = 1;
	let totalEventSeats = 12;
	let bulkNames = '';

	// Sample data
	const sampleData = [];

	// Initialize with sample data
	sampleData.forEach(person => {
		people.push({
			id: nextId++,
			name: person.name,
			status: person.status,
			seatStatus: 'none'
		});
	});

	function bulkAddPeople() {
		if (!bulkNames.trim()) {
			alert('Please enter names to add');
			return;
		}

		const lines = bulkNames.split('\n');
		let addedCount = 0;

		lines.forEach(line => {
			let name = line.trim();
			name = name.replace(/^[•\-\*\+]\s*/, '');
			name = name.replace(/^\d+[\.\)]\s*/, '');

			if (name && !people.find(p => p.name.toLowerCase() === name.toLowerCase())) {
				$$invalidate(12, people = [
					...people,
					{
						id: nextId++,
						name,
						status: 'member',
						seatStatus: 'none'
					}
				]);

				addedCount++;
			}
		});

		$$invalidate(2, bulkNames = '');
		alert(`Added ${addedCount} people`);
	}

	function updatePersonStatus(id, newStatus) {
		$$invalidate(12, people = people.map(p => {
			if (p.id === id) {
				const updated = { ...p, status: newStatus };

				if (newStatus === 'excluded' || newStatus === 'no-show') {
					updated.seatStatus = 'none';
				}

				return updated;
			}

			return p;
		}));
	}

	function moveToNoShow(id) {
		updatePersonStatus(id, 'no-show');
	}

	function deletePerson(id) {
		$$invalidate(12, people = people.filter(person => person.id !== id));
	}

	function randomizeSeats() {
		const volunteers = people.filter(p => p.status === 'volunteer' && p.status !== 'excluded' && p.status !== 'no-show');
		const members = people.filter(p => p.status === 'member' && p.status !== 'excluded' && p.status !== 'no-show');
		$$invalidate(12, people = people.map(p => ({ ...p, seatStatus: 'none' })));

		volunteers.forEach(person => {
			$$invalidate(12, people = people.map(p => p.id === person.id
			? { ...p, seatStatus: 'selected' }
			: p));
		});

		const remainingSeats = Math.max(0, totalEventSeats - volunteers.length);
		const shuffledMembers = [...members].sort(() => Math.random() - 0.5);

		shuffledMembers.forEach((person, index) => {
			$$invalidate(12, people = people.map(p => {
				if (p.id === person.id) {
					if (index < remainingSeats) {
						return { ...p, seatStatus: 'selected' };
					} else if (index < remainingSeats + totalEventSeats) {
						return { ...p, seatStatus: 'waitlist' };
					} else {
						return { ...p, seatStatus: 'goodluck' };
					}
				}

				return p;
			}));
		});
	}

	function exportData() {
		let csv = 'Name,Status,SeatStatus\n';

		people.forEach(person => {
			csv += `"${person.name}","${person.status}","${person.seatStatus}"\n`;
		});

		const blob = new Blob([csv], { type: 'text/csv' });
		const url = window.URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = 'event-registration-data.csv';
		a.click();
		window.URL.revokeObjectURL(url);
	}

	function textarea_input_handler() {
		bulkNames = this.value;
		$$invalidate(2, bulkNames);
	}

	function input_input_handler() {
		totalEventSeats = to_number(this.value);
		$$invalidate(1, totalEventSeats);
	}

	const change_handler = (person, e) => updatePersonStatus(person.id, e.target.value);
	const click_handler = person => moveToNoShow(person.id);
	const click_handler_1 = person => deletePerson(person.id);

	$$self.$$set = $$props => {
		if ('props' in $$props) $$invalidate(11, props = $$props.props);
	};

	$$self.$$.update = () => {
		if ($$self.$$.dirty & /*people*/ 4096) {
			// Reactive computed values
			$$invalidate(0, columns = {
				whatsapp: [...people],
				excluded: people.filter(p => p.status === 'excluded'),
				members: people.filter(p => p.status === 'member'),
				volunteers: people.filter(p => p.status === 'volunteer'),
				selected: people.filter(p => p.seatStatus === 'selected'),
				waitlist: people.filter(p => p.seatStatus === 'waitlist'),
				goodluck: people.filter(p => p.seatStatus === 'goodluck'),
				noShow: people.filter(p => p.status === 'no-show')
			});
		}

		if ($$self.$$.dirty & /*columns*/ 1) {
			$$invalidate(4, maxRows = Math.max(columns.whatsapp.length, columns.excluded.length, columns.members.length, columns.volunteers.length, columns.selected.length + 1, columns.waitlist.length + 1, columns.goodluck.length + 1, columns.noShow.length, 3));
		}

		if ($$self.$$.dirty & /*people, columns*/ 4097) {
			$$invalidate(3, stats = {
				total: people.length,
				excluded: columns.excluded.length,
				members: columns.members.length,
				volunteers: columns.volunteers.length,
				selected: columns.selected.length,
				waitlist: columns.waitlist.length,
				goodluck: columns.goodluck.length,
				noShow: columns.noShow.length
			});
		}
	};

	return [
		columns,
		totalEventSeats,
		bulkNames,
		stats,
		maxRows,
		bulkAddPeople,
		updatePersonStatus,
		moveToNoShow,
		deletePerson,
		randomizeSeats,
		exportData,
		props,
		people,
		textarea_input_handler,
		input_input_handler,
		change_handler,
		click_handler,
		click_handler_1
	];
}

class Component extends SvelteComponent {
	constructor(options) {
		super();
		init(this, options, instance, create_fragment, safe_not_equal, { props: 11 });
	}
}

export { Component as default };
